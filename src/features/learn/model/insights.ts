import type { LearnSetting, LearnSource } from "./types";

/**
 * Insights (fork, L-610): short, checked thoughts on UX, design, motion and
 * product. The phone uses the same file (mobile/src/features/learn/shared).
 *
 * Every card with a source was read against that page on 2026-12-31. The words
 * and pictures are our own. A card without a source is common practice.
 */
export const INSIGHT_LABELS = ["Law", "Principle", "Tip", "Fact", "Research"] as const;
export type InsightLabel = (typeof INSIGHT_LABELS)[number];

export const INSIGHT_TOPICS = ["ux", "design", "motion", "product"] as const;
export type InsightTopic = (typeof INSIGHT_TOPICS)[number];
export const INSIGHT_TOPIC_LABEL: Record<InsightTopic, string> = {
  ux: "UX",
  design: "Design",
  motion: "Motion",
  product: "Product",
};

export type Insight = {
  id: string;
  label: InsightLabel;
  topic: InsightTopic;
  /** The whole thought in one short sentence. */
  line: string;
  name: string;
  why: string;
  /** Where it applies. */
  where: string;
  /** When not to follow it. */
  avoid: string;
  source?: LearnSource;
};

const lawsOfUx = (slug: string): LearnSource => ({ label: "Laws of UX", url: `https://lawsofux.com/${slug}/` });
const nng = (slug: string): LearnSource => ({
  label: "Nielsen Norman Group",
  url: `https://www.nngroup.com/articles/${slug}/`,
});
const w3c = (slug: string): LearnSource => ({
  label: "W3C",
  url: `https://www.w3.org/WAI/WCAG22/Understanding/${slug}.html`,
});
const webDev = (slug: string): LearnSource => ({ label: "web.dev", url: `https://web.dev/articles/${slug}` });
const IXDF: LearnSource = {
  label: "Interaction Design Foundation",
  url: "https://ixdf.org/literature/article/ui-animation-how-to-apply-disney-s-12-principles-of-animation-to-ui-design",
};
const wikipedia = (slug: string): LearnSource => ({ label: "Wikipedia", url: `https://en.wikipedia.org/wiki/${slug}` });
const mdn = (slug: string): LearnSource => ({
  label: "MDN",
  url: `https://developer.mozilla.org/en-US/docs/Web/CSS/${slug}`,
});

export const INSIGHTS: readonly Insight[] = [
  // UX
  {
    id: "fitts",
    label: "Law",
    topic: "ux",
    line: "Bigger, closer buttons are quicker to hit.",
    name: "Fitts's Law",
    why: "The time to reach something grows with its distance and shrinks with its size.",
    where: "Main buttons, phone thumbs, menus that open at the pointer",
    avoid: "Not for dangerous actions. Keep Delete smaller and away from the main button.",
    source: lawsOfUx("fittss-law"),
  },
  {
    id: "hick",
    label: "Law",
    topic: "ux",
    line: "More choices take longer to choose from.",
    name: "Hick's Law",
    why: "Every extra option has to be read and compared before anyone can decide.",
    where: "Dropdowns, onboarding, pricing, settings",
    avoid: "Not for lists people already know, such as countries. Add search there instead.",
    source: lawsOfUx("hicks-law"),
  },
  {
    id: "jakob",
    label: "Law",
    topic: "ux",
    line: "People expect your app to work like the ones they already use.",
    name: "Jakob's Law",
    why: "Most of their time is spent in other products, so familiar patterns need no learning.",
    where: "Navigation, checkout, search, settings",
    avoid: "Not a reason to copy the look. Keep the pattern, change the character.",
    source: lawsOfUx("jakobs-law"),
  },
  {
    id: "response",
    label: "Research",
    topic: "ux",
    line: "Under a tenth of a second feels instant.",
    name: "Response time limits",
    why: "Around one second, people notice the wait but keep their train of thought. Around ten, they leave.",
    where: "Button feedback, typing, toggles, loading states",
    avoid: "Not a reason to hide slow work. Show progress when it is slow.",
    source: nng("response-times-3-important-limits"),
  },
  {
    id: "miller",
    label: "Law",
    topic: "ux",
    line: "Group long things into small pieces, so people can hold them.",
    name: "Miller's Law",
    why: "Short-term memory keeps only a few items, about seven. Small groups fit more into each one.",
    where: "Card numbers, codes, long forms, dashboards",
    avoid: "Not a limit of seven menu items. A menu is read, not remembered.",
    source: lawsOfUx("millers-law"),
  },
  {
    id: "disclosure",
    label: "Principle",
    topic: "ux",
    line: "Show the few common options first, and the rest when asked.",
    name: "Progressive disclosure",
    why: "Beginners see less to learn and make fewer mistakes, and experts still find everything.",
    where: "Advanced settings, filters, export, print",
    avoid: "Not for something most people need every time. Hiding that costs a click for everyone.",
    source: nng("progressive-disclosure"),
  },
  {
    id: "defaults",
    label: "Research",
    topic: "ux",
    line: "Many people keep whatever is already chosen.",
    name: "The power of defaults",
    why: "A default saves effort and reads as advice, so choose the one that is right for most people.",
    where: "Settings, quantities, dates, notification choices",
    avoid: "Never preselect something that costs money or shares private data.",
    source: nng("the-power-of-defaults"),
  },
  {
    id: "placeholder",
    label: "Research",
    topic: "ux",
    line: "A hint that vanishes when you type is soon forgotten.",
    name: "Labels outside the field",
    why: "Once the hint is gone, checking it means deleting what was typed. A label above stays.",
    where: "Sign-up, checkout, long forms",
    avoid: "A single search box is fine with only a hint inside.",
    source: nng("form-design-placeholders"),
  },
  {
    id: "recognition",
    label: "Principle",
    topic: "ux",
    line: "Let people pick it from a list instead of remembering it.",
    name: "Recognition over recall",
    why: "Seeing something gives the memory more clues than an empty box does.",
    where: "Recent files, search suggestions, saved addresses, commands",
    avoid: "Experts still want a quick way to type. Offer both.",
    source: nng("recognition-and-recall"),
  },
  {
    id: "undo",
    label: "Principle",
    topic: "ux",
    line: "Undo is kinder than “Are you sure?”",
    name: "Undo over confirm",
    why: "People stop reading a question they see every day. Undo helps after the mistake, when they notice it.",
    where: "Delete, archive, move, bulk edits",
    avoid: "Do ask first when it really can't be undone, or costs a lot.",
    source: nng("confirmation-dialog"),
  },
  {
    id: "errors",
    label: "Principle",
    topic: "ux",
    line: "Put the error beside its cause, and say how to fix it.",
    name: "Helpful errors",
    why: "A message next to the field needs no searching. Plain words without blame keep people going.",
    where: "Forms, payments, uploads, sign-in",
    avoid: "Don't complain while someone is still typing. Wait until they leave the field.",
    source: nng("error-message-guidelines"),
  },
  {
    id: "empty",
    label: "Principle",
    topic: "ux",
    line: "An empty screen should say what goes there and how to start.",
    name: "Useful empty states",
    why: "A blank page looks broken. One sentence and one button turn it into a first step.",
    where: "New accounts, no results, cleared lists",
    avoid: "Not with a tour. One line and one action are enough.",
    source: nng("empty-state-interface-design"),
  },
  {
    id: "banner",
    label: "Research",
    topic: "ux",
    line: "People skip anything that looks like an ad.",
    name: "Banner blindness",
    why: "Eyes have learned to jump past bright boxes and side columns, even when they hold something useful.",
    where: "Announcements, promos, tips at the side of a page",
    avoid: "Not a reason to shout louder. Put it in the content and style it like the content.",
    source: nng("banner-blindness-old-and-new-findings"),
  },
  {
    id: "reading",
    label: "Research",
    topic: "ux",
    line: "On an average web page, people read about a fifth of the words.",
    name: "People scan",
    why: "There is time for 28% at most, and 20% is more likely. Lead with the point and cut the rest.",
    where: "Landing pages, settings text, emails, help",
    avoid: "Not for contracts, prices or safety. Say those in full.",
    source: nng("how-little-do-users-read"),
  },
  {
    id: "zeigarnik",
    label: "Law",
    topic: "ux",
    line: "Unfinished things stay on people's minds.",
    name: "Zeigarnik Effect",
    why: "An open task is remembered better than a closed one, so showing what is left brings people back.",
    where: "Setup checklists, drafts, courses, profile progress",
    avoid: "Don't invent unfinished tasks. That's pressure, not help.",
    source: lawsOfUx("zeigarnik-effect"),
  },
  {
    id: "goal",
    label: "Law",
    topic: "ux",
    line: "The closer the finish, the faster people go.",
    name: "Goal-Gradient Effect",
    why: "Visible progress pulls people forward, most of all near the end.",
    where: "Checkout steps, onboarding, rewards, uploads",
    avoid: "Never fake progress. A bar that stalls at 99% loses trust.",
    source: lawsOfUx("goal-gradient-effect"),
  },
  {
    id: "serial",
    label: "Law",
    topic: "ux",
    line: "The first and the last are the ones people remember.",
    name: "Serial Position Effect",
    why: "The middle of a list fades, so put what matters at its ends.",
    where: "Menus, tab bars, feature lists, talks",
    avoid: "Not where order has a meaning, such as dates or the alphabet.",
    source: lawsOfUx("serial-position-effect"),
  },
  {
    id: "peak",
    label: "Law",
    topic: "ux",
    line: "People judge an experience by its best moment and its end.",
    name: "Peak-End Rule",
    why: "Memory keeps the strongest moment and the last one, not the average.",
    where: "Success screens, checkout, onboarding, cancelling",
    avoid: "A lovely ending can't repair a broken middle.",
    source: lawsOfUx("peak-end-rule"),
  },
  {
    id: "target",
    label: "Fact",
    topic: "ux",
    line: "Tap targets should be at least 24 by 24 pixels.",
    name: "Minimum target size",
    why: "WCAG 2.2 asks for this at AA level, with exceptions such as links in a sentence.",
    where: "Icon buttons, table rows, close buttons",
    avoid: "It's a minimum, not a goal. Phones deserve more.",
    source: w3c("target-size-minimum"),
  },
  {
    id: "dragging",
    label: "Fact",
    topic: "ux",
    line: "Whatever can be dragged should also work with a click.",
    name: "A way without dragging",
    why: "Dragging is hard with a tremor, a trackpad or one hand. WCAG 2.2 asks for another way at AA level.",
    where: "Boards, sliders, reordering, maps",
    avoid: "Not needed when the drag itself is the point, such as drawing.",
    source: w3c("dragging-movements"),
  },
  {
    id: "spinner",
    label: "Research",
    topic: "ux",
    line: "Under one second, show no spinner at all.",
    name: "Match the loader to the wait",
    why: "A flash of spinner only distracts. After about a second show one, and past ten show how much is left.",
    where: "Saving, searching, uploads, exports",
    avoid: "The button should still react at once. That isn't a loader.",
    source: nng("progress-indicators"),
  },
  {
    id: "skeleton",
    label: "Research",
    topic: "ux",
    line: "A page's outline makes the wait feel shorter.",
    name: "Skeleton screens",
    why: "People see what is coming, so it feels as if the page is already arriving.",
    where: "Feeds, dashboards, whole pages that take a few seconds",
    avoid: "Not under one second, and not past ten. Use nothing, or a progress bar.",
    source: nng("skeleton-screens"),
  },
  // Design
  {
    id: "proximity",
    label: "Law",
    topic: "design",
    line: "Things placed close together read as one group.",
    name: "Law of Proximity",
    why: "Spacing groups things before anyone reads a word, so you often don't need a box or a line.",
    where: "Forms, settings, cards, captions under pictures",
    avoid: "Not when space is very tight. Use a divider or a heading there.",
    source: nng("gestalt-proximity"),
  },
  {
    id: "restorff",
    label: "Law",
    topic: "design",
    line: "The one that looks different is the one people remember.",
    name: "Von Restorff Effect",
    why: "One contrasting item stands out. If several compete, none of them does.",
    where: "Main action, recommended plan, unread items",
    avoid: "Never use colour alone. Add a word, size or icon too.",
    source: lawsOfUx("von-restorff-effect"),
  },
  {
    id: "contrast",
    label: "Fact",
    topic: "design",
    line: "Normal text needs a contrast of at least 4.5 to 1.",
    name: "Minimum contrast",
    why: "This is the WCAG AA level. Large text may go down to 3 to 1.",
    where: "Grey captions, placeholders, text on glass",
    avoid: "Logos and disabled controls are exempt.",
    source: w3c("contrast-minimum"),
  },
  {
    id: "region",
    label: "Law",
    topic: "design",
    line: "A shared background makes things belong together.",
    name: "Law of Common Region",
    why: "A soft fill or a border groups items even when they are far apart or look different.",
    where: "Cards, toolbars, summary boxes, table groups",
    avoid: "Not a box in a box in a box. Try spacing first.",
    source: lawsOfUx("law-of-common-region"),
  },
  {
    id: "similarity",
    label: "Law",
    topic: "design",
    line: "Things that look alike are expected to work alike.",
    name: "Law of Similarity",
    why: "Shape, size and colour tell people what kind of thing it is before they try it.",
    where: "Links, buttons, tags, list rows",
    avoid: "Don't make plain text look like a link, or a label look like a button.",
    source: lawsOfUx("law-of-similarity"),
  },
  {
    id: "connected",
    label: "Law",
    topic: "design",
    line: "A line between two things says they are related.",
    name: "Law of Uniform Connectedness",
    why: "Joined things look more related than things that are only near each other.",
    where: "Steps, timelines, trees, threads",
    avoid: "Too many lines become a web. Join only what matters.",
    source: lawsOfUx("law-of-uniform-connectedness"),
  },
  {
    id: "pragnanz",
    label: "Law",
    topic: "design",
    line: "The eye turns a complex picture into the simplest shape.",
    name: "Law of Prägnanz",
    why: "Simple forms take less effort to see, and they are easier to remember.",
    where: "Icons, logos, charts, page layout",
    avoid: "Don't simplify until it could mean two things.",
    source: lawsOfUx("law-of-pr%C3%A4gnanz"),
  },
  {
    id: "aesthetic",
    label: "Research",
    topic: "design",
    line: "People forgive small problems in a design that looks good.",
    name: "Aesthetic-usability effect",
    why: "Pleasant interfaces feel easier to use, even when they aren't.",
    where: "First screens, landing pages, usability tests",
    avoid: "In testing, this can hide real problems. Watch what people do, not what they say.",
    source: nng("aesthetic-usability-effect"),
  },
  {
    id: "remove",
    label: "Tip",
    topic: "design",
    line: "Take one thing away before you call it finished.",
    name: "Remove one thing",
    why: "The last addition is often decoration. Removing it makes the rest stronger.",
    where: "Cards, headers, empty states",
    avoid: "Never remove a label people need to understand an icon.",
  },
  {
    id: "squint",
    label: "Tip",
    topic: "design",
    line: "Squint at the page: what still stands out is what people see first.",
    name: "The squint test",
    why: "Blur hides the words and leaves size, colour and spacing, which decide the order.",
    where: "Landing pages, dashboards, posters, pricing",
    avoid: "It checks the order, not the meaning. Read the page afterwards.",
    source: nng("visual-hierarchy-ux-definition"),
  },
  {
    id: "line-length",
    label: "Research",
    topic: "design",
    line: "Lines of 50 to 75 characters are the easiest to read.",
    name: "Line length",
    why: "In long lines the eye loses its place. In very short ones it jumps too often.",
    where: "Articles, product text, chat replies, help pages",
    avoid: "Not for tables, code or short labels.",
    source: { label: "Baymard Institute", url: "https://baymard.com/blog/line-length-readability" },
  },
  {
    id: "tabular",
    label: "Tip",
    topic: "design",
    line: "Give every digit the same width, and columns line up.",
    name: "Tabular numbers",
    why: "In most fonts a 1 is narrower than an 8, so changing numbers shake. One CSS setting stops it.",
    where: "Prices, tables, timers, counters",
    avoid: "Not for numbers inside a sentence or a big headline. They look too loose.",
    source: mdn("font-variant-numeric"),
  },
  {
    id: "balance",
    label: "Tip",
    topic: "design",
    line: "Don't leave one word alone on a heading's last line.",
    name: "Balanced headings",
    why: "Even lines look planned. In CSS, “text-wrap: balance” does it for you.",
    where: "Page titles, cards, dialogs, empty states",
    avoid: "Not for long paragraphs. “Pretty” is the setting for those.",
    source: mdn("text-wrap"),
  },
  {
    id: "color-alone",
    label: "Fact",
    topic: "design",
    line: "Colour should never be the only sign.",
    name: "More than colour",
    why: "Not everyone sees the same colours. Add an icon, a word or a shape next to it.",
    where: "Errors, charts, status dots, required fields",
    avoid: "Colour is still useful. It just can't work alone.",
    source: w3c("use-of-color"),
  },
  {
    id: "icon-label",
    label: "Research",
    topic: "design",
    line: "Most icons need a word beside them.",
    name: "Label your icons",
    why: "Only a few, such as home, print and search, mean the same thing to nearly everyone.",
    where: "Tab bars, toolbars, settings, empty states",
    avoid: "In a tight toolbar for experts, a tooltip can carry the word.",
    source: nng("icon-usability"),
  },
  {
    id: "radius",
    label: "Tip",
    topic: "design",
    line: "Inner corners should be rounder by less than outer ones.",
    name: "Nested corners",
    why: "Outer radius minus the gap gives the inner one, so both curves share a centre and the gap stays even.",
    where: "Cards with pictures, buttons in bars, sheets",
    avoid: "When the gap is larger than the radius, just use a small one.",
  },
  {
    id: "accent",
    label: "Tip",
    topic: "design",
    line: "Keep the strong colour for the one thing you want pressed.",
    name: "One accent",
    why: "If the accent is also on icons, tags and headings, it no longer says “start here”.",
    where: "Main buttons, selected states, links",
    avoid: "Charts and categories need their own set of colours.",
  },
  // Motion
  {
    id: "staging",
    label: "Principle",
    topic: "motion",
    line: "Move one thing at a time, and the eye knows where to go.",
    name: "Staging",
    why: "When everything moves together, nothing leads. A short gap between items gives them an order.",
    where: "Page openings, card grids, menus, success moments",
    avoid: "Not for long lists. After about six items the wait gets annoying.",
    source: IXDF,
  },
  {
    id: "landing",
    label: "Principle",
    topic: "motion",
    line: "Things that arrive should start fast and land softly.",
    name: "Soft landing",
    why: "A quick start feels like an answer to the click. A slow finish lets the eye catch up.",
    where: "Popovers, side panels, toasts, new list items",
    avoid: "Not for things that leave. Those should speed up and go.",
    source: nng("animation-duration"),
  },
  {
    id: "duration",
    label: "Research",
    topic: "motion",
    line: "Most interface motion belongs between 100 and 500 milliseconds.",
    name: "How long to move",
    why: "Shorter is hard to notice, and half a second already starts to drag. Longer distances get more time.",
    where: "Toggles near 100, menus near 200, panels near 300",
    avoid: "Not for story moments, such as a first launch. Those may take longer, once.",
    source: nng("animation-duration"),
  },
  {
    id: "leaving",
    label: "Research",
    topic: "motion",
    line: "Let things leave a little faster than they came.",
    name: "Quick exits",
    why: "A new thing needs a look. A closed one is done, so about 300 ms in and 200 ms out feels right.",
    where: "Dialogs, menus, toasts, panels",
    avoid: "When Undo depends on seeing where it went, slow it down.",
    source: nng("animation-duration"),
  },
  {
    id: "anticipation",
    label: "Principle",
    topic: "motion",
    line: "A small move first tells people what is about to happen.",
    name: "Anticipation",
    why: "A button that lifts under the pointer says it can be pressed, before anyone presses it.",
    where: "Hover states, drag handles, pull to refresh",
    avoid: "Never delay the action itself for the sake of the build-up.",
    source: IXDF,
  },
  {
    id: "follow",
    label: "Principle",
    topic: "motion",
    line: "Not every part should stop at the same moment.",
    name: "Follow through",
    why: "In real things, lighter parts arrive a touch later. A tiny lag makes a panel feel alive.",
    where: "Cards with pictures, sheets, tab changes",
    avoid: "Keep the lag tiny. More than a tenth of a second looks loose.",
    source: IXDF,
  },
  {
    id: "transform",
    label: "Tip",
    topic: "motion",
    line: "Animate position and opacity, not width and height.",
    name: "Cheap motion",
    why: "Moving and fading don't make the browser lay out the page again, so they stay smooth.",
    where: "Anything that slides, grows or fades",
    avoid: "Scaling stretches text and corners. Fade the content separately.",
    source: webDev("animations-guide"),
  },
  {
    id: "source",
    label: "Tip",
    topic: "motion",
    line: "Open things from the place that was clicked.",
    name: "Grow from the source",
    why: "The eye is already there, so people see what caused it and where it goes back to.",
    where: "Menus, popovers, picture previews",
    avoid: "Not for alerts that nobody asked for. They have no source.",
  },
  {
    id: "frequency",
    label: "Tip",
    topic: "motion",
    line: "The more often people see it, the less it should move.",
    name: "Motion wears out",
    why: "A flourish is charming once and in the way by the fiftieth time.",
    where: "Tabs, shortcuts, menus used all day",
    avoid: "Rare moments, such as a finished setup, can have more.",
    source: nng("animation-usability"),
  },
  {
    id: "reduced",
    label: "Fact",
    topic: "motion",
    line: "For some people, moving screens cause real dizziness.",
    name: "Reduced motion",
    why: "Sliding and parallax can bring on nausea and headaches. Follow the system setting and fade instead.",
    where: "Page transitions, parallax, zooms, carousels",
    avoid: "It doesn't mean nothing may change. A short fade is fine.",
    source: w3c("animation-from-interactions"),
  },
  {
    id: "shift",
    label: "Tip",
    topic: "motion",
    line: "Keep a space ready for what is still loading.",
    name: "No jumping pages",
    why: "When a late picture pushes the page down, people lose their place or press the wrong thing.",
    where: "Pictures, ads, banners, embedded content",
    avoid: "Content that opens right after a click may push the rest down.",
    source: webDev("cls"),
  },
  // Product
  {
    id: "pareto",
    label: "Principle",
    topic: "product",
    line: "A few features usually do most of the work.",
    name: "Pareto Principle",
    why: "Roughly 80% of the results come from 20% of the causes. Find that part and polish it first.",
    where: "Roadmaps, bug lists, redesigns",
    avoid: "A rarely used thing can still be vital, such as export or account recovery.",
    source: lawsOfUx("pareto-principle"),
  },
  {
    id: "tesler",
    label: "Law",
    topic: "product",
    line: "Some complexity can't be removed, only moved.",
    name: "Tesler's Law",
    why: "Either the product deals with it or the person using it does.",
    where: "Defaults, import, address forms, permissions",
    avoid: "Don't hide controls that experts need every day.",
    source: lawsOfUx("teslers-law"),
  },
  {
    id: "goodhart",
    label: "Law",
    topic: "product",
    line: "When a number becomes the goal, it stops telling the truth.",
    name: "Goodhart's Law",
    why: "People find ways to move the number without the good it stood for.",
    where: "Sign-ups, time in app, ticket counts, team goals",
    avoid: "Still measure. Pair each number with one that would drop if you cheat.",
    source: wikipedia("Goodhart%27s_law"),
  },
  {
    id: "kano",
    label: "Principle",
    topic: "product",
    line: "Nobody praises the basics, but everyone leaves without them.",
    name: "Kano model",
    why: "Some features only avoid anger, some please more the better they are, and a few delight.",
    where: "Choosing what to build, first releases, reviews",
    avoid: "Don't guess which is which. Ask how people would feel without it.",
    source: wikipedia("Kano_model"),
  },
  {
    id: "gall",
    label: "Law",
    topic: "product",
    line: "Big things that work grew from small things that worked.",
    name: "Gall's Law",
    why: "A complex system made in one go hides its faults everywhere. A small one shows them early.",
    where: "New products, rewrites, automations, design systems",
    avoid: "Simple is no promise either. It has to work first, then grow.",
    source: wikipedia("John_Gall_(author)"),
  },
  {
    id: "five",
    label: "Research",
    topic: "product",
    line: "Five people find most of the usability problems.",
    name: "Test with five",
    why: "After the fifth you mostly see the same things again. Fix them, then test with five more.",
    where: "Prototypes, new flows, redesigns",
    avoid: "Not for numbers. Surveys and A/B tests need far more people.",
    source: nng("why-you-only-need-to-test-with-5-users"),
  },
  {
    id: "watch",
    label: "Principle",
    topic: "product",
    line: "Watch what people do, not what they say.",
    name: "Watch, don't ask",
    why: "People guess badly about what they will use, and they are polite. Their hands are honest.",
    where: "Interviews, feature requests, usability tests",
    avoid: "Do listen for the reasons, after you have seen what happened.",
    source: nng("first-rule-of-usability-dont-listen-to-users"),
  },
  {
    id: "loss",
    label: "Research",
    topic: "product",
    line: "Losing something hurts more than gaining the same feels good.",
    name: "Loss aversion",
    why: "People choose the safe option, so show what they keep and make trying it free of risk.",
    where: "Trials, plan changes, cancelling, deleting",
    avoid: "Don't scare people with false countdowns or losses.",
    source: nng("prospect-theory"),
  },
  {
    id: "anchor",
    label: "Research",
    topic: "product",
    line: "The first number people see colours every number after it.",
    name: "Anchoring",
    why: "It becomes the point to compare with, even when it has nothing to do with the choice.",
    where: "Pricing pages, suggested amounts, estimates",
    avoid: "Never invent an old price. It has to be one people really paid.",
    source: nng("anchoring-principle"),
  },
  {
    id: "extra-costs",
    label: "Research",
    topic: "product",
    line: "Surprise costs are the top reason people leave a checkout.",
    name: "Show the full price early",
    why: "Leaving out people who were only looking, 40% name shipping, tax or fees as the reason.",
    where: "Product pages, carts, plan pickers, bookings",
    avoid: "If the exact cost isn't known yet, show a range.",
    source: { label: "Baymard Institute", url: "https://baymard.com/lists/cart-abandonment-rate" },
  },
];

const BY_ID = new Map(INSIGHTS.map((insight) => [insight.id, insight]));

export function insightById(id: string): Insight | undefined {
  return BY_ID.get(id);
}

/** What the person said about a card: "known" shows it less, "saved" shows it more. */
export type InsightMark = "known" | "saved";
export type InsightMarks = ReadonlyMap<string, InsightMark>;

const MARK_PREFIX = "insight:";

/** A mark is a Learn setting, so it syncs with the phone like the rest of Learn. */
export function markSetting(id: string, mark: InsightMark): LearnSetting {
  return { id: markSettingId(id), text: mark };
}

export function markSettingId(id: string): string {
  return `${MARK_PREFIX}${id}`;
}

export function insightMarks(settings: ReadonlyMap<string, LearnSetting>): InsightMarks {
  const marks = new Map<string, InsightMark>();
  for (const { id, text } of settings.values()) {
    if (id.startsWith(MARK_PREFIX) && (text === "known" || text === "saved")) marks.set(id.slice(MARK_PREFIX.length), text);
  }
  return marks;
}

/** How many of the last shown cards can't come back yet. */
export const RECENT_INSIGHTS = 5;
const WEIGHT: Record<InsightMark, number> = { saved: 2.5, known: 0.25 };

/** The next card: saved ones come more often, known ones rarely, recent ones not at all. */
export function pickInsight(
  marks: InsightMarks,
  recent: readonly string[],
  random: () => number = Math.random,
  all: readonly Insight[] = INSIGHTS,
): Insight {
  const skip = new Set(recent.slice(0, RECENT_INSIGHTS));
  const left = all.filter(({ id }) => !skip.has(id));
  const pool = left.length ? left : all;
  const weights = pool.map(({ id }) => {
    const mark = marks.get(id);
    return mark ? WEIGHT[mark] : 1;
  });
  let at = random() * weights.reduce((sum, weight) => sum + weight, 0);
  const index = weights.findIndex((weight) => (at -= weight) < 0);
  return pool[index < 0 ? pool.length - 1 : index];
}

export type MarkFilter = "all" | InsightMark;
export type InsightFilter = { topic: InsightTopic | "all"; label: InsightLabel | "all"; mark: MarkFilter };

export function filterInsights({ topic, label, mark }: InsightFilter, marks: InsightMarks): Insight[] {
  return INSIGHTS.filter(
    (insight) =>
      (topic === "all" || insight.topic === topic) &&
      (label === "all" || insight.label === label) &&
      (mark === "all" || marks.get(insight.id) === mark),
  );
}
