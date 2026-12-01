import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { getDatabase } from './src/database/schema';
import { getMeta } from './src/database/dao';
import { LoginScreen } from './src/screens/LoginScreen';
import { WorkspaceScreen } from './src/screens/WorkspaceScreen';
import type { AuthUser } from './src/types/models';

const Stack = createNativeStackNavigator();

export default function App() {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    let mounted = true;
    async function bootstrap() {
      await getDatabase();
      const [token, userJson] = await Promise.all([
        getMeta('auth_token'),
        getMeta('auth_user'),
      ]);
      if (mounted && token && userJson) {
        try {
          setUser(JSON.parse(userJson) as AuthUser);
        } catch {
          setUser(null);
        }
      }
      if (mounted) setReady(true);
    }
    void bootstrap();
    return () => {
      mounted = false;
    };
  }, []);

  if (!ready) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#ea580c" />
      </View>
    );
  }

  return (
    <NavigationContainer>
      <Stack.Navigator>
        {user ? (
          <Stack.Screen name="Workspace" options={{ title: 'Vesta' }}>
            {() => <WorkspaceScreen user={user} onLogout={() => setUser(null)} />}
          </Stack.Screen>
        ) : (
          <Stack.Screen name="Login" options={{ headerShown: false }}>
            {() => <LoginScreen onLoginSuccess={(u) => setUser(u)} />}
          </Stack.Screen>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#ffffff',
  },
});
