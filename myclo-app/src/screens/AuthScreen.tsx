import { useMemo, useState } from 'react'
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { hasSupabaseConfig } from '../config/env'
import { useAuth } from '../auth/AuthContext'

const COL = {
  ink: '#000000',
  paper: '#ffffff',
  yellow: '#ffc56e',
}

const BORDER = 3

export default function AuthScreen() {
  const { signIn, signUp } = useAuth()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const title = useMemo(() => (mode === 'login' ? '登录 MyClo' : '注册账号'), [mode])

  const onSubmit = async () => {
    setError(null)
    setBusy(true)
    try {
      const action = mode === 'login' ? signIn : signUp
      const { error: err } = await action(email, password)
      if (err) {
        setError(err.message)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <SafeAreaView style={styles.page}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>{title}</Text>
          {!hasSupabaseConfig ? (
            <Text style={styles.warn}>未配置 Supabase：请在 .env 设置 EXPO_PUBLIC_SUPABASE_URL 与 EXPO_PUBLIC_SUPABASE_ANON_KEY</Text>
          ) : null}
          {error ? <Text style={styles.err}>{error}</Text> : null}

          <Text style={styles.label}>邮箱</Text>
          <TextInput
            style={styles.input}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            placeholder="you@example.com"
            placeholderTextColor="rgba(0,0,0,0.45)"
            value={email}
            onChangeText={setEmail}
          />

          <Text style={styles.label}>密码</Text>
          <TextInput
            style={styles.input}
            secureTextEntry
            placeholder="至少 6 位"
            placeholderTextColor="rgba(0,0,0,0.45)"
            value={password}
            onChangeText={setPassword}
          />

          <Pressable style={[styles.primaryBtn, busy && styles.disabled]} onPress={onSubmit} disabled={busy}>
            <Text style={styles.primaryText}>{busy ? '请稍候…' : mode === 'login' ? '登录' : '注册'}</Text>
          </Pressable>

          <Pressable
            style={styles.switchBtn}
            onPress={() => {
              setMode(mode === 'login' ? 'register' : 'login')
              setError(null)
            }}
          >
            <Text style={styles.switchText}>{mode === 'login' ? '没有账号？注册' : '已有账号？登录'}</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: COL.yellow,
  },
  flex: {
    flex: 1,
  },
  scroll: {
    padding: 20,
    gap: 8,
  },
  title: {
    fontSize: 26,
    fontWeight: '900',
    color: COL.ink,
    marginBottom: 8,
  },
  warn: {
    color: COL.ink,
    marginBottom: 8,
    fontSize: 13,
  },
  err: {
    color: '#b91c1c',
    marginBottom: 8,
    fontSize: 13,
  },
  label: {
    fontWeight: '700',
    color: COL.ink,
    marginTop: 4,
  },
  input: {
    borderWidth: BORDER,
    borderColor: COL.ink,
    backgroundColor: COL.paper,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 12,
    color: COL.ink,
  },
  primaryBtn: {
    marginTop: 16,
    backgroundColor: COL.ink,
    borderRadius: 14,
    borderWidth: BORDER,
    borderColor: COL.ink,
    paddingVertical: 12,
    alignItems: 'center',
  },
  disabled: {
    opacity: 0.6,
  },
  primaryText: {
    color: COL.paper,
    fontWeight: '800',
  },
  switchBtn: {
    marginTop: 12,
    alignItems: 'center',
  },
  switchText: {
    color: COL.ink,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
})
