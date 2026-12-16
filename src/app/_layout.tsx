import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useColorScheme } from "react-native";

export default function RootLayout() {
  const dark = useColorScheme() !== "light";
  return (
    <>
      <StatusBar style={dark ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: dark ? "#101014" : "#f6f6f8" },
          headerTintColor: dark ? "#fff" : "#111",
          headerTitleStyle: { fontWeight: "700" },
        }}
      >
        <Stack.Screen name="index" options={{ title: "Scan-Journal" }} />
        <Stack.Screen name="journal" options={{ title: "Journal & Auswertung" }} />
      </Stack>
    </>
  );
}
