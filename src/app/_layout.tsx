import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";

export default function RootLayout() {
  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: "#faf5ec" },
          headerTintColor: "#3d3327",
          headerTitleStyle: { fontWeight: "800" },
          headerShadowVisible: false,
        }}
      >
        <Stack.Screen name="index" options={{ title: "Scan-Journal", headerShown: false }} />
        <Stack.Screen name="journal" options={{ title: "Journal & Bestand" }} />
        <Stack.Screen name="recipes" options={{ title: "Rezepte" }} />
        <Stack.Screen name="recipe-form" options={{ title: "Rezept bearbeiten" }} />
      </Stack>
    </>
  );
}
