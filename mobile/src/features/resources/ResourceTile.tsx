import { Image } from "expo-image";
import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Icon } from "@/ui/Icon";
import { radii, themedStyles, useColors } from "@/ui/theme";

import { useResourcePreview } from "./resourceFiles";
import { excerptOf, TYPE_ICON } from "./ResourceRow";
import { hostOf, showsVideo, TYPE_META, type Resource } from "./shared/resourceModel";

/** The item's picture; without one, its first words, or its site's or type's icon. */
function Cover({ resource }: { resource: Resource }) {
  const styles = useStyles();
  const colors = useColors();
  const { uri, loading } = useResourcePreview(resource);
  const words = uri || loading ? "" : excerptOf(resource);
  return (
    <View style={styles.cover}>
      {uri ? (
        <Image
          source={{ uri }}
          contentFit="cover"
          recyclingKey={uri}
          transition={150}
          style={StyleSheet.absoluteFill}
          accessible={false}
        />
      ) : words ? (
        <Text style={styles.words} numberOfLines={6}>
          {words}
        </Text>
      ) : resource.favicon ? (
        <Image source={{ uri: resource.favicon }} contentFit="contain" style={styles.favicon} accessible={false} />
      ) : (
        <Icon name={TYPE_ICON[resource.type]} size={28} color={colors.muted} />
      )}
      {uri && showsVideo(resource) ? (
        <View style={styles.play}>
          <Icon name="play" size={20} color="#ffffff" />
        </View>
      ) : null}
    </View>
  );
}

/** Fork (Hari, L-595): one saved item in the grid: its picture over its title and where it is from. */
export const ResourceTile = memo(function ResourceTile({
  resource,
  onOpen,
  onMenu,
}: {
  resource: Resource;
  onOpen: (resource: Resource) => void;
  onMenu: (resource: Resource) => void;
}) {
  const styles = useStyles();
  const type = TYPE_META[resource.type].label;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${type}: ${resource.title}`}
      accessibilityHint="Opens it. Touch and hold for more."
      accessibilityActions={[{ name: "longpress", label: "More" }]}
      onAccessibilityAction={() => onMenu(resource)}
      onPress={() => onOpen(resource)}
      onLongPress={() => onMenu(resource)}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
    >
      <Cover resource={resource} />
      <View style={styles.about}>
        <Text style={styles.title} numberOfLines={2}>
          {resource.title}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {hostOf(resource.url) || type}
        </Text>
      </View>
    </Pressable>
  );
});

const useStyles = themedStyles((colors) => ({
  tile: {
    gap: 8,
    padding: 6,
    borderRadius: radii.row + 6,
    borderCurve: "continuous",
  },
  pressed: { backgroundColor: colors.selection },
  cover: {
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.row,
    borderCurve: "continuous",
    overflow: "hidden",
    backgroundColor: colors.fill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.stroke,
  },
  words: { alignSelf: "stretch", padding: 12, color: colors.muted, fontSize: 14, lineHeight: 19 },
  favicon: { width: 32, height: 32, borderRadius: 8 },
  play: {
    position: "absolute",
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
    backgroundColor: "rgba(0, 0, 0, 0.55)",
  },
  about: { gap: 2, paddingHorizontal: 2, paddingBottom: 4 },
  title: { color: colors.content, fontSize: 14, lineHeight: 19, fontWeight: "600" },
  meta: { color: colors.faint, fontSize: 12, lineHeight: 16 },
}));
