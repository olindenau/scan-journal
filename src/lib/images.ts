import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system/legacy";
import { Alert } from "react-native";

/** Foto aufnehmen oder aus der Galerie wählen. Liefert die URI des
 * Original-Bildes oder null (Abbruch / keine Berechtigung). */
export async function requestAndPickImage(
  useCamera: boolean
): Promise<string | null> {
  const perm = useCamera
    ? await ImagePicker.requestCameraPermissionsAsync()
    : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    Alert.alert(
      "Zugriff fehlt",
      useCamera
        ? "Für Fotos braucht die App Kamera-Zugriff (Einstellungen → Apps → Scan-Journal → Berechtigungen)."
        : "Für die Galerie braucht die App Zugriff auf deine Fotos (Einstellungen → Apps → Scan-Journal → Berechtigungen)."
    );
    return null;
  }
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ["images"],
    quality: 0.5,
    allowsEditing: true,
    aspect: [1, 1],
  };
  const result = useCamera
    ? await ImagePicker.launchCameraAsync(options)
    : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || result.assets.length === 0) return null;
  return result.assets[0].uri;
}

/** Bild dauerhaft ins App-Verzeichnis kopieren (Galerie-URIs können
 * sich ändern/verfallen). Eindeutiger Dateiname pro Aufruf, damit
 * React Native nicht das alte Bild aus dem Cache zeigt. Eine alte
 * Datei im App-Verzeichnis wird dabei gelöscht. */
export async function storeImageCopy(
  uri: string,
  baseName: string,
  oldImageUri?: string | null
): Promise<string> {
  const docDir = FileSystem.documentDirectory ?? "";
  const dest = `${docDir}${baseName}-${Date.now()}.jpg`;
  if (oldImageUri && oldImageUri.startsWith(docDir)) {
    try {
      await FileSystem.deleteAsync(oldImageUri, { idempotent: true });
    } catch {}
  }
  await FileSystem.copyAsync({ from: uri, to: dest });
  return dest;
}

/** Alte Bilddatei im App-Verzeichnis löschen (falls vorhanden). */
export async function deleteStoredImage(
  imageUri?: string | null
): Promise<void> {
  const docDir = FileSystem.documentDirectory ?? "";
  if (imageUri && imageUri.startsWith(docDir)) {
    try {
      await FileSystem.deleteAsync(imageUri, { idempotent: true });
    } catch {}
  }
}
