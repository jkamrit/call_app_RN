import React, { useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { RTCView } from 'react-native-webrtc';
import { useCall } from '../contexts/CallContext';

export const CallScreen = ({ navigation }: any) => {
    const { callStatus, incomingCallerName, acceptCall, rejectCall, endCall, localStream, remoteStream } = useCall();

    // Return to home if idle
    useEffect(() => {
        if (callStatus === 'idle') {
            navigation.goBack();
        }
    }, [callStatus]);

    return (
        <View style={styles.container}>
            {callStatus === 'calling' && (
                <View style={styles.center}>
                    <Text style={styles.statusText}>Calling...</Text>
                    <TouchableOpacity style={[styles.btn, styles.endBtn]} onPress={endCall}>
                        <Text style={styles.btnText}>Cancel</Text>
                    </TouchableOpacity>
                </View>
            )}

            {callStatus === 'incoming' && (
                <View style={styles.center}>
                    <Text style={styles.statusText}>Incoming Call from {incomingCallerName}</Text>
                    <View style={styles.row}>
                        <TouchableOpacity style={[styles.btn, styles.acceptBtn]} onPress={acceptCall}>
                            <Text style={styles.btnText}>Accept</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={[styles.btn, styles.endBtn]} onPress={rejectCall}>
                            <Text style={styles.btnText}>Decline</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            )}

            {callStatus === 'active' && (
                <View style={styles.activeContainer}>
                    {remoteStream && (
                        <RTCView
                            streamURL={remoteStream.toURL()}
                            style={styles.remoteVideo}
                            objectFit="cover"
                        />
                    )}

                    {localStream && (
                        <RTCView
                            streamURL={localStream.toURL()}
                            style={styles.localVideo}
                            objectFit="cover"
                            zOrder={1}
                        />
                    )}

                    <View style={styles.controls}>
                        <TouchableOpacity style={[styles.btn, styles.endBtn]} onPress={endCall}>
                            <Text style={styles.btnText}>End Call</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#222' },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    statusText: { fontSize: 24, color: 'white', marginBottom: 40 },
    row: { flexDirection: 'row', gap: 20 },
    btn: { paddingVertical: 15, paddingHorizontal: 30, borderRadius: 30, elevation: 3 },
    acceptBtn: { backgroundColor: '#4caf50' },
    endBtn: { backgroundColor: '#ff4c4c' },
    btnText: { color: 'white', fontWeight: 'bold', fontSize: 16 },
    activeContainer: { flex: 1 },
    remoteVideo: { flex: 1, backgroundColor: 'black' },
    localVideo: { position: 'absolute', top: 40, right: 20, width: 100, height: 150, backgroundColor: 'black', borderRadius: 10, overflow: 'hidden' },
    controls: { position: 'absolute', bottom: 40, width: '100%', alignItems: 'center' }
});
