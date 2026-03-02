import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { useCall } from '../contexts/CallContext';
import { API_BASE_URL } from '../config';

export const HomeScreen = ({ navigation }: any) => {
    const { user, tokens, logout } = useAuth();
    const { startCall, callStatus } = useCall();
    const [users, setUsers] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchUsers();
    }, []);

    const fetchUsers = async () => {
        if (!tokens) return;
        try {
            const response = await fetch(`${API_BASE_URL}/api/users/`, {
                headers: { Authorization: `Bearer ${tokens.access}` }
            });
            if (response.ok) {
                const data = await response.json();
                console.log("====", data);
                // Filter out ourselves
                setUsers(data.filter((u: any) => u.id !== user?.id));
            }
        } catch (e) {
            console.error('Failed to fetch users', e);
        } finally {
            setLoading(false);
        }
    };

    const handleCall = (targetId: number) => {
        startCall(targetId);
    };

    // Navigate to CallScreen if status changes from idle
    useEffect(() => {
        if (callStatus !== 'idle') {
            navigation.navigate('Call');
        }
    }, [callStatus]);

    if (loading) {
        return <ActivityIndicator style={styles.container} />;
    }

    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <Text style={styles.title}>Welcome, {user?.username}!</Text>
                <TouchableOpacity onPress={logout} style={styles.logoutBtn}>
                    <Text style={styles.logoutText}>Logout</Text>
                </TouchableOpacity>
            </View>

            <Text style={styles.subtitle}>Registered Users:</Text>
            <FlatList
                data={users}
                keyExtractor={item => item.id.toString()}
                renderItem={({ item }) => (
                    <View style={styles.userCard}>
                        <Text style={styles.userName}>{item.username}</Text>
                        <TouchableOpacity style={styles.callBtn} onPress={() => handleCall(item.id)}>
                            <Text style={styles.callText}>Call</Text>
                        </TouchableOpacity>
                    </View>
                )}
                ListEmptyComponent={<Text style={styles.empty}>No other users found.</Text>}
            />
        </View>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, padding: 20, backgroundColor: '#f5f5f5' },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
    title: { fontSize: 20, fontWeight: 'bold' },
    logoutBtn: { padding: 10, backgroundColor: '#ff4c4c', borderRadius: 5 },
    logoutText: { color: 'white', fontWeight: 'bold' },
    subtitle: { fontSize: 16, marginBottom: 10, color: '#555' },
    userCard: { flexDirection: 'row', justifyContent: 'space-between', padding: 15, backgroundColor: 'white', borderRadius: 8, marginBottom: 10, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, elevation: 2 },
    userName: { fontSize: 18, alignSelf: 'center' },
    callBtn: { backgroundColor: '#4caf50', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 5 },
    callText: { color: 'white', fontWeight: 'bold' },
    empty: { textAlign: 'center', marginTop: 20, color: '#888' }
});
