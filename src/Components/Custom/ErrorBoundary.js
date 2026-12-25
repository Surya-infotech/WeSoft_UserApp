import AsyncStorage from "@react-native-async-storage/async-storage";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { LANGUAGE_CODE_STORAGE_KEY, translateByLocale } from "../../context/translation";

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, locale: "en" };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidMount() {
    this.syncLocale();
  }

  componentDidCatch(error, errorInfo) {
    this.syncLocale();
    if (__DEV__) {
      console.error("[ErrorBoundary]", error, errorInfo);
    }
  }

  syncLocale = async () => {
    try {
      const stored = await AsyncStorage.getItem(LANGUAGE_CODE_STORAGE_KEY);
      if (stored && stored !== this.state.locale) {
        this.setState({ locale: stored });
      }
    } catch {
      // ignore storage errors
    }
  };

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      const t = (key) => translateByLocale(this.state.locale, key);
      return (
        <View style={styles.container}>
          <Text style={styles.title}>{t("somethingWentWrong")}</Text>
          <Text style={styles.subtitle}>{t("unexpectedscreenerror")}</Text>
          <TouchableOpacity style={styles.button} onPress={this.handleRetry} activeOpacity={0.85}>
            <Text style={styles.buttonText}>{t("tryagain")}</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: "#FFFFFF",
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
    color: "#111827",
    marginBottom: 8,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 14,
    color: "#4B5563",
    textAlign: "center",
    marginBottom: 20,
    lineHeight: 20,
  },
  button: {
    backgroundColor: "#6200EA",
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "600",
  },
});

export default ErrorBoundary;
