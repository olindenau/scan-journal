import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";

const CREAM = "#faf5ec";
const BROWN = "#3d3327";

/** Root-Layout: Die Tabs-Gruppe plus Detail-Seiten im Stack.
 * Als Stack-Screens bekommen Rezeptansicht, Rezept-Editor und
 * Produkt-Formular einen echten Zurück-Knopf, der genau dorthin
 * zurückkehrt, woher die Seite geöffnet wurde (z. B. Rezeptübersicht
 * mit den gefundenen Rezepten). */
export default function RootLayout() {
  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: CREAM },
          headerTintColor: BROWN,
          headerTitleStyle: { fontWeight: "800" },
          headerShadowVisible: false,
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="recipe-detail" options={{ title: "Rezept" }} />
        <Stack.Screen
          name="recipe-scan"
          options={{ title: "Rezept scannen" }}
        />
        <Stack.Screen
          name="recipe-form"
          options={{ title: "Rezept bearbeiten" }}
        />
        <Stack.Screen
          name="product-form"
          options={{ title: "Produkt anlegen" }}
        />
        <Stack.Screen
          name="journal-list"
          options={{ title: "Bestand" }}
        />
      </Stack>
    </>
  );
}
