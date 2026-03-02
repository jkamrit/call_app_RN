import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAuth } from '../contexts/AuthContext';

import { LoginScreen, RegisterScreen } from '../screens/AuthScreens';
import { HomeScreen } from '../screens/HomeScreen';
import { CallScreen } from '../screens/CallScreen';

const Stack = createNativeStackNavigator();

export const AppNavigator = () => {
    const { tokens, isLoading } = useAuth();

    if (isLoading) {
        return null; // Or a splash screen
    }

    return (
        <NavigationContainer>
            <Stack.Navigator screenOptions={{ headerShown: false }}>
                {!tokens ? (
                    // Auth Stack
                    <>
                        <Stack.Screen name="Login" component={LoginScreen} />
                        <Stack.Screen name="Register" component={RegisterScreen} />
                    </>
                ) : (
                    // Main Stack
                    <>
                        <Stack.Screen name="Home" component={HomeScreen} options={{ headerShown: true, title: 'Call App' }} />
                        <Stack.Screen name="Call" component={CallScreen} />
                    </>
                )}
            </Stack.Navigator>
        </NavigationContainer>
    );
};
