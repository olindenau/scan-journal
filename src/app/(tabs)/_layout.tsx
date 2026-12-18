import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";

const CREAM = "#faf5ec";
const GREEN = "#2f7d4f";
const BROWN = "#3d3327";
const GREY = "#9a8b72";

/** Die vier Haupt-Reiter der App. Detail-Seiten (Rezept etc.) liegen
 * außerhalb dieser Gruppe im Root-Stack, damit der Zurück-Knopf dort
 * wieder dorthin führt, woher man kam. */
export default function TabsLayout() {
  return (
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
      <Tabs.Screen
        name="settings"
        options={{
          title: "Einstellungen",
          tabBarLabel: "Mehr",
          tabBarIcon: ({ color, size }: { color: any; size: number }) => (
            <Ionicons name="settings-outline" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
