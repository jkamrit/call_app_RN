import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { RTCPeerConnection, RTCIceCandidate, RTCSessionDescription, mediaDevices, MediaStream } from 'react-native-webrtc';
import { PermissionsAndroid, Platform } from 'react-native';
import { WS_BASE_URL, API_BASE_URL } from '../config';
import { useAuth } from './AuthContext';

interface CallContextType {
    localStream: MediaStream | null;
    remoteStream: MediaStream | null;
    callStatus: 'idle' | 'calling' | 'incoming' | 'active';
    incomingCallerName: string | null;
    startCall: (targetId: number) => void;
    acceptCall: () => void;
    rejectCall: () => void;
    endCall: () => void;
}

const CallContext = createContext<CallContextType | undefined>(undefined);

export const CallProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { user, tokens } = useAuth();

    const [localStream, setLocalStream] = useState<MediaStream | null>(null);
    const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
    const [callStatus, setCallStatus] = useState<'idle' | 'calling' | 'incoming' | 'active'>('idle');
    const [incomingCallerName, setIncomingCallerName] = useState<string | null>(null);
    const [targetUserId, setTargetUserId] = useState<number | null>(null);
    const [sessionId, setSessionId] = useState<string | null>(null);

    const ws = useRef<WebSocket | null>(null);
    const pc = useRef<RTCPeerConnection | null>(null);
    const iceServers = useRef<any[]>([]);
    const pendingCandidates = useRef<RTCIceCandidate[]>([]);
    const targetRef = useRef<number | null>(null);

    useEffect(() => {
        if (user && tokens) {
            connectWebSocket();
        } else {
            ws.current?.close();
        }
        return () => ws.current?.close();
    }, [user, tokens]);

    const connectWebSocket = () => {
        if (!user || !tokens) return;
        const url = `${WS_BASE_URL}/ws/call/${user.id}/?token=${tokens.access}`;
        console.log('Connecting to WebSocket:', url);
        ws.current = new WebSocket(url);

        ws.current.onopen = () => console.log('[WS] Connected to:', url);
        ws.current.onclose = (e) => console.log('[WS] Disconnected:', e.code, e.reason);
        ws.current.onerror = (e) => console.error('[WS] Error:', e);

        ws.current.onmessage = (event) => {
            const msg = JSON.parse(event.data);
            console.log('[WS] Incoming Message:', msg.type, msg);
            handleSignalingMessage(msg);
        };
    };

    const handleSignalingMessage = async (msg: any) => {
        switch (msg.type) {
            case 'credentials':
                iceServers.current = msg.payload.ice_servers;
                createPeerConnection();
                break;
            case 'ring':
                const senderId = msg.sender || msg.payload.caller_id;
                setIncomingCallerName(msg.payload.caller_name);
                setTargetUserId(senderId);
                targetRef.current = senderId;
                setCallStatus('incoming');
                break;
            case 'offer':
                if (!pc.current) createPeerConnection();
                await pc.current?.setRemoteDescription(new RTCSessionDescription(msg.payload));
                // Add pending candidates that arrived before the offer
                while (pendingCandidates.current.length > 0) {
                    const candidate = pendingCandidates.current.shift();
                    if (candidate) pc.current?.addIceCandidate(candidate);
                }
                break;
            case 'answer':
                await pc.current?.setRemoteDescription(new RTCSessionDescription(msg.payload));
                setCallStatus('active');
                logCallSession(); // Alice logs the call when Bob answers
                break;
            case 'ice':
                const candidate = new RTCIceCandidate(msg.payload);
                if (pc.current?.remoteDescription) {
                    pc.current.addIceCandidate(candidate);
                } else {
                    pendingCandidates.current.push(candidate);
                }
                break;
            case 'end':
                cleanupCall();
                setCallStatus('idle');
                break;
            case 'reject':
                cleanupCall();
                setCallStatus('idle');
                if (callStatus === 'calling' && sessionId) {
                    updateCallSession('rejected', 0);
                }
                break;
        }
    };

    const createPeerConnection = () => {
        if (pc.current) return;
        pc.current = new RTCPeerConnection({ iceServers: iceServers.current });

        // Handle ICE Candidates
        // @ts-ignore
        pc.current.onicecandidate = (event: any) => {
            if (event.candidate && targetRef.current) {
                console.log('[WebRTC] Local ICE Candidate generated');
                sendSignalingMessage({
                    type: 'ice',
                    target: targetRef.current,
                    payload: event.candidate,
                });
            }
        };

        // Handle Remote Stream
        // @ts-ignore
        pc.current.ontrack = (event: any) => {
            console.log('[WebRTC] Remote track received');
            if (event.streams && event.streams[0]) {
                setRemoteStream(event.streams[0]);
            }
        };
    };

    const initMedia = async () => {
        // Get Local Stream
        const isFront = true;
        const sourceInfos = await mediaDevices.enumerateDevices() as any[];
        let videoSourceId;
        for (let i = 0; i < sourceInfos.length; i++) {
            const sourceInfo = sourceInfos[i];
            if (sourceInfo.kind === 'videoinput' && sourceInfo.facing === (isFront ? 'front' : 'environment')) {
                videoSourceId = sourceInfo.deviceId;
            }
        }
        const stream = await mediaDevices.getUserMedia({
            audio: true,
            video: {
                width: 640,
                height: 480,
                frameRate: 30,
                facingMode: (isFront ? 'user' : 'environment'),
                deviceId: videoSourceId
            }
        });

        setLocalStream(stream);

        // Add local stream to PC
        stream.getTracks().forEach((track) => {
            pc.current?.addTrack(track, stream);
        });
        return stream;
    };

    const sendSignalingMessage = (msg: any) => {
        if (ws.current && ws.current.readyState === WebSocket.OPEN) {
            console.log('[WS] Sending Message:', msg.type, msg);
            ws.current.send(JSON.stringify(msg));
        } else {
            console.warn('[WS] Cannot send message, socket not open. State:', ws.current?.readyState);
        }
    };

    const requestCallPermissions = async () => {
        if (Platform.OS === 'android') {
            const permissions = [
                PermissionsAndroid.PERMISSIONS.CAMERA,
                PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
            ];

            if (Platform.Version >= 31) {
                // @ts-ignore
                permissions.push(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT);
            }

            if (Platform.Version >= 33) {
                // @ts-ignore
                permissions.push(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
            }

            try {
                const granted = await PermissionsAndroid.requestMultiple(permissions);
                const allGranted = Object.values(granted).every(
                    (status) => status === PermissionsAndroid.RESULTS.GRANTED
                );
                return allGranted;
            } catch (err) {
                console.warn(err);
                return false;
            }
        }
        return true;
    };

    const startCall = async (targetId: number) => {
        console.log('[Call] Initiating call to:', targetId);
        const hasPermissions = await requestCallPermissions();
        if (!hasPermissions) {
            console.error('Permissions not granted');
            setCallStatus('idle');
            return;
        }

        setTargetUserId(targetId);
        targetRef.current = targetId;
        setCallStatus('calling');

        // Send Ring immediately to notify recipient
        sendSignalingMessage({
            type: 'ring',
            target: targetId,
            payload: {
                caller_id: user?.id,
                caller_name: user?.username,
            },
        });

        if (!pc.current) createPeerConnection();
        await initMedia();

        // Create and Send Offer
        const offer = await pc.current?.createOffer({});
        if (offer) {
            await pc.current?.setLocalDescription(offer);
            sendSignalingMessage({
                type: 'offer',
                target: targetId,
                payload: offer,
            });
        }
    };

    const acceptCall = async () => {
        console.log('[Call] Accepting call from:', targetUserId);
        if (!targetUserId) return;

        const hasPermissions = await requestCallPermissions();
        if (!hasPermissions) {
            console.error('Permissions not granted');
            rejectCall();
            return;
        }

        setCallStatus('active');
        await initMedia();

        // Create and Send Answer
        const answer = await pc.current?.createAnswer();
        if (answer) {
            await pc.current?.setLocalDescription(answer);
            sendSignalingMessage({
                type: 'answer',
                target: targetUserId,
                payload: answer,
            });
        }
    };

    const rejectCall = () => {
        if (!targetUserId) return;
        sendSignalingMessage({
            type: 'reject',
            target: targetUserId,
            payload: {},
        });
        cleanupCall();
        setCallStatus('idle');
    };

    const endCall = () => {
        if (!targetUserId) return;
        sendSignalingMessage({
            type: 'end',
            target: targetUserId,
            payload: {},
        });

        if (callStatus === 'active' && sessionId) {
            updateCallSession('completed', 180); // Dummy duration for now, ideally track time
        }
        cleanupCall();
        setCallStatus('idle');
    };

    const cleanupCall = () => {
        if (pc.current) {
            pc.current.close();
            pc.current = null;
        }
        if (localStream) {
            localStream.getTracks().forEach(track => track.stop());
            setLocalStream(null);
        }
        setRemoteStream(null);
        setTargetUserId(null);
        pendingCandidates.current = [];
    };

    const logCallSession = async () => {
        if (!targetUserId || !tokens) return;
        try {
            const res = await fetch(`${API_BASE_URL}/api/call/session/`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${tokens.access}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    receiver: targetUserId,
                    status: 'completed'
                })
            });
            const data = await res.json();
            if (data.id) setSessionId(data.id);
        } catch (e) {
            console.error("Failed to log call", e);
        }
    };

    const updateCallSession = async (status: string, duration: number) => {
        if (!sessionId || !tokens) return;
        try {
            await fetch(`${API_BASE_URL}/api/call/session/${sessionId}/`, {
                method: 'PATCH',
                headers: {
                    'Authorization': `Bearer ${tokens.access}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    status,
                    duration_seconds: duration,
                    ended_at: new Date().toISOString()
                })
            });
        } catch (e) {
            console.error("Failed to update call session", e);
        }
    };

    return (
        <CallContext.Provider value={{
            localStream, remoteStream, callStatus, incomingCallerName,
            startCall, acceptCall, rejectCall, endCall
        }}>
            {children}
        </CallContext.Provider>
    );
};

export const useCall = () => {
    const context = useContext(CallContext);
    if (context === undefined) {
        throw new Error('useCall must be used within a CallProvider');
    }
    return context;
};
