import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { StatusBar } from "expo-status-bar";

const CREAM = "#faf5ec";
const GREEN = "#2f7d4f";
const BROWN = "#3d3327";
const GREY = "#9a8b72";

export default function RootLayout() {
  return (
    <>
      <StatusBar style="dark" />
      <Tabs
        screenOptions={{
          headerStyle: { backgroundColor: CREAM },
          headerTintColor: BROWN,
          headerTitleStyle: { fontWeight: "800" },
          headerShadowVisible: false,
          tabBarActiveTintColor: GREEN,
          tabBarInactiveTintColor: GREY,
          tabBarStyle: { backgroundColor: "#fffdf8", borderTopColor: "#ece2cf" },
          tabBarLabelStyle: { fontWeight: "700", fontSize: 11 },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: "Scannen",
            headerShown: false,
            tabBarIcon: ({ color, size }: { color: any; size: number }) => (
              <Ionicons name="scan-outline" size={size} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="journal"
          options={{
            title: "Bestand",
            tabBarIcon: ({ color, size }: { color: any; size: number }) => (
              <Ionicons name="archive-outline" size={size} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="recipes"
          options={{
            title: "Rezepte",
            tabBarIcon: ({ color, size }: { color: any; size: number }) => (
              <Ionicons name="restaurant-outline" size={size} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="stats"
          options={{
            title: "Statistik",
            tabBarIcon: ({ color, size }: { color: any; size: number }) => (
              <Ionicons name="stats-chart-outline" size={size} color={color} />
            ),
          }}
        />
        {/* Rezept-Editor und Rezeptansicht: über Rezepte-Tab erreichbar, kein eigener Reiter */}
        <Tabs.Screen
          name="recipe-form"
          options={{ title: "Rezept bearbeiten", href: null }}
        />
        <Tabs.Screen
          name="recipe-detail"
          options={{ title: "Rezept", href: null }}
        />
        <Tabs.Screen
          name="product-form"
          options={{ title: "Produkt anlegen", href: null }}
        />
      </Tabs>
    </>
  );
}
