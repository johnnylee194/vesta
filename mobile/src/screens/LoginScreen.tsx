import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { getMeta, setMeta } from '../database/dao';
import { DEFAULT_API_URL, loginApi } from '../sync/api';
import type { AuthUser } from '../types/models';

interface LoginScreenProps {
  onLoginSuccess: (user: AuthUser) => void;
}

export function LoginScreen({ onLoginSuccess }: LoginScreenProps) {
  const [serverUrl, setServerUrl] = useState(DEFAULT_API_URL);
  const [username, setUsername] = useState('owner');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void getMeta('api_url').then((saved) => {
      if (saved) setServerUrl(saved);
    });
  }, []);

  const handleLogin = async () => {
    if (!password.trim()) {
      setError('请输入访问口令');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const normalizedUrl = serverUrl.trim() || DEFAULT_API_URL;
      const result = await loginApi(normalizedUrl, password, username.trim() || undefined);
      await setMeta('api_url', normalizedUrl);
      await setMeta('auth_token', result.token);
      await setMeta('auth_user', JSON.stringify(result.user));
      onLoginSuccess(result.user);
    } catch (err: any) {
      setError(err?.message || '连接服务端失败，请检查地址与口令');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.container}
    >
      <View style={styles.card}>
        <Text style={styles.brand}>🔥 Vesta</Text>
        <Text style={styles.subtitle}>守护圣火与内敛秩序 · 个人独立工作台</Text>

        <Text style={styles.label}>自托管服务端地址</Text>
        <TextInput
          style={styles.input}
          value={serverUrl}
          onChangeText={setServerUrl}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="http://192.168.1.100:10030"
        />

        <Text style={styles.label}>主账号</Text>
        <TextInput
          style={styles.input}
          value={username}
          onChangeText={setUsername}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="owner"
        />

        <Text style={styles.label}>访问口令</Text>
        <TextInput
          style={styles.input}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="请输入 Vesta 口令"
        />

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={() => void handleLogin()}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>进入工作台</Text>
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
    backgroundColor: '#f8fafc',
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  brand: {
    fontSize: 28,
    fontWeight: '700',
    textAlign: 'center',
    color: '#0f172a',
  },
  subtitle: {
    fontSize: 12,
    color: '#64748b',
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 24,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 14,
    backgroundColor: '#f8fafc',
  },
  error: {
    color: '#dc2626',
    fontSize: 12,
    marginBottom: 12,
  },
  button: {
    backgroundColor: '#ea580c',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
  },
});
