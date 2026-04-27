import { useFonts } from 'expo-font'
import { ActivityIndicator, SafeAreaView, StyleSheet } from 'react-native'
import { ArchivoBlack_400Regular } from '@expo-google-fonts/archivo-black'
import { DMSans_400Regular, DMSans_600SemiBold, DMSans_700Bold } from '@expo-google-fonts/dm-sans'
import { AuthProvider, useAuth } from './src/auth/AuthContext'
import AuthScreen from './src/screens/AuthScreen'
import MainShell from './src/screens/MainShell'

const COL = {
  ink: '#000000',
  yellow: '#ffc56e',
}

function Gate() {
  const [fontsLoaded] = useFonts({
    ArchivoBlack_400Regular,
    DMSans_400Regular,
    DMSans_600SemiBold,
    DMSans_700Bold,
  })
  const { session, loading } = useAuth()

  if (!fontsLoaded || loading) {
    return (
      <SafeAreaView style={styles.boot}>
        <ActivityIndicator size="large" color={COL.ink} />
      </SafeAreaView>
    )
  }

  if (!session) {
    return <AuthScreen />
  }

  return <MainShell />
}

export default function App() {
  return (
    <AuthProvider>
      <Gate />
    </AuthProvider>
  )
}

const styles = StyleSheet.create({
  boot: {
    flex: 1,
    backgroundColor: COL.yellow,
    justifyContent: 'center',
    alignItems: 'center',
  },
})
