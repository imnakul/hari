import { useHeaderHeight } from "expo-router/react-navigation";
import { memo, useMemo, useRef, useState, type ReactElement } from "react";
import { Linking, Pressable, Text, View, type FlatList } from "react-native";
import Animated, { FadeIn, LinearTransition, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SvgXml } from "react-native-svg";

import { Segments } from "@/features/pc/ComputerParts";
import { Dropdown } from "@/ui/Dropdown";
import * as Haptics from "@/ui/haptics";
import { Icon } from "@/ui/Icon";
import { showNotice } from "@/ui/notices";
import { mix, radii, themedStyles, useColors, useScheme, withAlpha } from "@/ui/theme";

import { EmptyBox, forget, IconAction, keep } from "./LearnParts";
import { useLearnState } from "./learnStore";
import { insightArt } from "./shared/insightArt";
import {
  filterInsights,
  INSIGHT_LABELS,
  INSIGHT_TOPIC_LABEL,
  INSIGHT_TOPICS,
  insightMarks,
  INSIGHTS,
  markSetting,
  markSettingId,
  type Insight,
  type InsightFilter,
  type InsightLabel,
  type InsightMark,
  type MarkFilter,
} from "./shared/insights";

const MOVE_MS = 260;
const THUMB = { width: 112, height: 70 };
/** The same quiet colours as the desktop (insightPicture.css). */
const KIND_COLOR: Record<InsightLabel, string> = {
  Law: "#8fb8d8",
  Principle: "#a9c79a",
  Tip: "#e3bd7a",
  Fact: "#d99f9f",
  Research: "#b7a9dc",
};
const TOPICS = [
  { value: "all" as const, label: "All topics" },
  ...INSIGHT_TOPICS.map((topic) => ({ value: topic, label: INSIGHT_TOPIC_LABEL[topic] })),
];
const KINDS = [{ value: "all" as const, label: "All kinds" }, ...INSIGHT_LABELS.map((label) => ({ value: label, label }))];
const MARKS: { value: MarkFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "saved", label: "Saved" },
  { value: "known", label: "Known" },
];
const EMPTY: Record<MarkFilter, string> = {
  all: "Pick another topic or kind.",
  saved: "Tap the bookmark on a card to save it here.",
  known: "Tap the tick on a card you already know.",
};

function Kind({ label }: { label: InsightLabel }) {
  const styles = useStyles();
  const colors = useColors();
  const light = useScheme() === "light";
  return <Text style={[styles.kind, { color: mix(KIND_COLOR[label], colors.content, light ? 0.55 : 0.18) }]}>{label}</Text>;
}

const Picture = memo(function Picture({ id }: { id: string }) {
  const xml = useMemo(() => insightArt(id), [id]);
  return xml ? <SvgXml xml={xml} width="100%" height="100%" /> : null;
});

function Part({ title, text }: { title: string; text: string }) {
  const styles = useStyles();
  return (
    <View>
      <Text style={styles.partTitle}>{title}</Text>
      <Text style={styles.text}>{text}</Text>
    </View>
  );
}

function setMark(id: string, mark: InsightMark, on: boolean): void {
  void Haptics.selectionAsync();
  if (on) keep({ kind: "setting", value: markSetting(id, mark) });
  else forget("setting", markSettingId(id));
}

const Card = memo(function Card({
  insight,
  mark,
  open,
  still,
  onOpen,
  onNext,
}: {
  insight: Insight;
  mark: InsightMark | undefined;
  open: boolean;
  still: boolean;
  onOpen: (id: string | null) => void;
  onNext: (id: string) => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  if (!open) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: false }}
        accessibilityLabel={`${insight.label}. ${insight.line}${mark ? `, ${mark}` : ""}`}
        onPress={() => onOpen(insight.id)}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <View style={styles.thumb}>
          <Picture id={insight.id} />
        </View>
        <View style={styles.words}>
          <View style={styles.kindRow}>
            <Kind label={insight.label} />
            {mark ? <Icon name={mark === "saved" ? "bookmark" : "check"} size={14} color={colors.accent} /> : null}
          </View>
          <Text style={styles.line} numberOfLines={3}>
            {insight.line}
          </Text>
        </View>
      </Pressable>
    );
  }
  const { source } = insight;
  return (
    <Animated.View entering={still ? undefined : FadeIn.duration(MOVE_MS)} style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: true }}
        accessibilityLabel={`${insight.label}. ${insight.line}`}
        onPress={() => onOpen(null)}
        style={styles.head}
      >
        <View style={styles.picture}>
          <Picture id={insight.id} />
        </View>
        <Kind label={insight.label} />
        <Text style={styles.title}>{insight.line}</Text>
      </Pressable>
      <Part title={insight.name} text={insight.why} />
      <Part title="Where it applies" text={insight.where} />
      <Part title="When not to" text={insight.avoid} />
      <View style={styles.foot}>
        {source ? (
          <Text
            accessibilityRole="link"
            numberOfLines={2}
            style={[styles.source, styles.link]}
            onPress={() => {
              Linking.openURL(source.url).catch(() => showNotice("Couldn’t open the link", source.url, "error"));
            }}
          >
            {source.label}
          </Text>
        ) : (
          <Text style={styles.source}>Common practice</Text>
        )}
        <IconAction
          icon="check"
          label="I know this: show it less"
          selected={mark === "known"}
          onPress={() => setMark(insight.id, "known", mark !== "known")}
        />
        <IconAction
          icon="bookmark"
          label="Save: show it more"
          selected={mark === "saved"}
          onPress={() => setMark(insight.id, "saved", mark !== "saved")}
        />
        <IconAction icon="chevronRight" label="Next" onPress={() => onNext(insight.id)} />
      </View>
    </Animated.View>
  );
});

/** Fork (Hari, L-610): short, checked thoughts on UX, design, motion and product, as on the desktop. */
export function InsightsList({ controls }: { controls: ReactElement }) {
  const styles = useStyles();
  const still = useReducedMotion();
  const { bottom } = useSafeAreaInsets();
  const top = useHeaderHeight() + 12;
  const { setting } = useLearnState().tables;
  const marks = useMemo(() => insightMarks(setting), [setting]);
  const [filter, setFilter] = useState<InsightFilter>({ topic: "all", label: "all", mark: "all" });
  const [open, setOpen] = useState<string | null>(null);
  const list = useRef<FlatList<Insight>>(null);
  const change = (patch: Partial<InsightFilter>) => {
    setFilter({ ...filter, ...patch });
    setOpen(null);
  };
  const matching = new Set(filterInsights(filter, marks));
  // The open card stays while it is read, even when its mark no longer fits the filter.
  const shown = INSIGHTS.filter((insight) => matching.has(insight) || insight.id === open);
  const next = (id: string) => {
    const index = (shown.findIndex((insight) => insight.id === id) + 1) % shown.length;
    setOpen(shown[index].id);
    // The card above folds away first, so the next one is measured in its new place.
    setTimeout(() => list.current?.scrollToIndex({ index, viewOffset: top, animated: !still }), 60);
  };
  return (
    <Animated.FlatList
      ref={list}
      data={shown}
      extraData={[open, marks]}
      keyExtractor={(insight) => insight.id}
      itemLayoutAnimation={still ? undefined : LinearTransition.duration(MOVE_MS)}
      renderItem={({ item }) => (
        <Card insight={item} mark={marks.get(item.id)} open={item.id === open} still={still} onOpen={setOpen} onNext={next} />
      )}
      // The next card was not drawn yet: it still opens, only without the scroll.
      onScrollToIndexFailed={() => undefined}
      ListHeaderComponent={
        <View>
          {controls}
          <View style={styles.filters}>
            <Dropdown title="Topic" value={filter.topic} options={TOPICS} onChange={(topic) => change({ topic })} />
            <Dropdown title="Kind" value={filter.label} options={KINDS} onChange={(label) => change({ label })} />
          </View>
          <View style={styles.marks}>
            <Segments tall label="Your marks" value={filter.mark} options={MARKS} onChange={(mark) => change({ mark })} />
          </View>
        </View>
      }
      ListEmptyComponent={<EmptyBox title="Nothing here yet" text={EMPTY[filter.mark]} />}
      initialNumToRender={8}
      windowSize={7}
      showsVerticalScrollIndicator={false}
      contentInsetAdjustmentBehavior="never"
      contentContainerStyle={[styles.list, { paddingTop: top, paddingBottom: bottom + 40 }]}
    />
  );
}

const useStyles = themedStyles((colors) => ({
  list: { paddingHorizontal: 20 },
  filters: { flexDirection: "row", gap: 8, marginBottom: 8 },
  marks: { alignItems: "flex-start", marginBottom: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 8 },
  pressed: { opacity: 0.7 },
  thumb: { ...THUMB, borderRadius: 10, overflow: "hidden" },
  words: { flex: 1, gap: 2 },
  kindRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  kind: { fontSize: 13, fontWeight: "600" },
  line: { color: colors.content, fontSize: 15, lineHeight: 20 },
  card: {
    gap: 12,
    marginVertical: 8,
    padding: 14,
    borderRadius: radii.card,
    backgroundColor: withAlpha(colors.content, 0.05),
  },
  head: { gap: 4 },
  picture: { width: "100%", aspectRatio: 8 / 5, borderRadius: 12, overflow: "hidden", marginBottom: 8 },
  title: { color: colors.content, fontSize: 20, lineHeight: 26, fontWeight: "600", letterSpacing: -0.2 },
  partTitle: { color: colors.content, fontSize: 15, lineHeight: 21, fontWeight: "600" },
  text: { color: colors.muted, fontSize: 15, lineHeight: 21 },
  foot: { flexDirection: "row", alignItems: "center" },
  source: { flex: 1, color: colors.muted, fontSize: 13, lineHeight: 18, paddingVertical: 6 },
  link: { textDecorationLine: "underline" },
}));
