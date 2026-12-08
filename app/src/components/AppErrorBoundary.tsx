import { Component, type ErrorInfo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing } from '@/theme';
import { AppText } from './AppText';
import { Button } from './Button';

interface Props {
  children: ReactNode;
  onRestart: () => void;
}

interface State {
  hasError: boolean;
}

export class AppErrorBoundary extends Component<Props, State> {
  override state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  override componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Keep error boundary clean; never log sensitive session or draft state.
  }

  private handleRestart = () => {
    this.setState({ hasError: false });
    this.props.onRestart();
  };

  override render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.container}>
          <Ionicons
            name="alert-circle-outline"
            size={48}
            color={colors.danger}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          />
          <AppText variant="title" tone="primary" style={styles.center}>
            Something went wrong
          </AppText>
          <AppText variant="body" tone="secondary" style={styles.center}>
            Your saved session and entry draft are safe. Tap below to restart.
          </AppText>
          <Button
            title="Restart"
            variant="primary"
            onPress={this.handleRestart}
            style={styles.btn}
          />
        </View>
      </SafeAreaView>
    );
  }
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.background,
  },
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
    maxWidth: 460,
    width: '100%',
    alignSelf: 'center',
  },
  center: {
    textAlign: 'center',
  },
  btn: {
    minWidth: 180,
    marginTop: spacing.sm,
  },
});

