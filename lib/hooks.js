// Hook starters for scripts (2026-12-05, Brandon: "something that helps us
// generate the hooks… place a hook into the place it's needed"). Built from
// the five angles in his 4-week content roadmap, reworded for a local owner
// talking to their own customers. {thing} = what the business does or the
// topic, {pain} = the customer's problem, {want} = what the customer wants.
// components/HookPicker.js fills the blanks and drops the line into the hook.

export const HOOK_ANGLES = [
  {
    id: "possible", name: "What's possible", say: "Their problem, and the better version waiting on the other side.",
    hooks: [
      "{want} is closer than you think. Here's what's in the way.",
      "Dealing with {pain}? Here's what it looks like when that's gone.",
      "If you want {want}, start here.",
      "Tired of {pain}? This one change fixes most of it.",
      "What if {pain} wasn't your problem anymore?",
      "{pain} isn't why you don't have {want}. This is.",
      "If {pain} sounds like you, I might be able to help.",
      "This is your sign to finally get {want}.",
      "If you want {want} this month, here's what to do.",
      "Picture {want}. Now here's how you get there.",
    ],
  },
  {
    id: "know", name: "Show you know", say: "Teach one thing. You're the expert, prove it in a sentence.",
    hooks: [
      "How to get {want}, from someone who does {thing} every day.",
      "Here's where most people go wrong with {thing}.",
      "3 mistakes that keep people from {want}.",
      "Give me 30 seconds and {thing} will finally make sense.",
      "The {thing} secret nobody talks about.",
      "If I could give you one piece of advice about {thing}, it's this.",
      "You'll never deal with {pain} again after this.",
      "3 red flags to watch for with {thing}.",
      "What good {thing} actually looks like.",
      "More people need to hear this about {thing}.",
      "Most {pain} comes from one thing.",
    ],
  },
  {
    id: "wait", name: "Why wait?", say: "Name what's holding them back, kindly, and knock it down.",
    hooks: [
      "Stop letting {pain} be the reason you don't have {want}.",
      "How much longer can you put up with {pain}?",
      "Think {thing} isn't for you? Here's why people say that.",
      "You don't need the perfect time to get {want}.",
      "The longer you wait on {pain}, the worse it gets. Here's why.",
      "What's really holding you back from {want}?",
      "You're not getting {want} because of this one thing.",
      "Before you put off {thing} again, watch this.",
    ],
  },
  {
    id: "proof", name: "Proof", say: "A real customer, a real result, and how it happened.",
    hooks: [
      "One of our customers went from {pain} to {want}. Here's how.",
      "3 things one customer did to get {want}.",
      "This one thing changed everything for a customer of ours.",
      "They came in with {pain}. Here's how they left.",
      "They got {want} faster than they expected. Here's what we did.",
      "Don't take my word for it. Here's what happened.",
      "People keep asking how they got {want}. This is how.",
      "Before and after: {pain} to {want}.",
    ],
  },
  {
    id: "human", name: "Be human", say: "Your story, your values, the person behind the counter.",
    hooks: [
      "I used to struggle with {pain} too. Here's what changed.",
      "{pain} almost stopped me from doing this.",
      "Why I started doing {thing}.",
      "I believe everyone deserves {want}. Here's why.",
      "The hardest part of {thing} right now, and how we're handling it.",
      "Something I see a lot around here: {pain}.",
      "I just learned something about {thing} that changed how I do it.",
      "What a day of {thing} really looks like.",
      "The lesson {thing} taught me the hard way.",
    ],
  },
];

export const HOOK_BLANKS = [
  { id: "thing", label: "What they do / the topic", ph: "gluten-free baking · roof repair", empty: "[topic]" },
  { id: "pain", label: "Their customer's problem", ph: "a leaky roof · boring lunches", empty: "[their problem]" },
  { id: "want", label: "What their customer wants", ph: "a dry basement · a cake everyone can eat", empty: "[what they want]" },
];

// "{pain} isn't why…" + { pain: "a leaky roof" } → "A leaky roof isn't why…"
export function fillHook(template, vals = {}) {
  const out = template.replace(/\{(\w+)\}/g, (_, k) => String(vals[k] || "").trim() || [...HOOK_BLANKS, { id: "word", empty: "[WORD]" }].find((b) => b.id === k)?.empty || "");
  return out.replace(/(^|[.?!:]\s+)([a-z])/g, (m, a, c) => a + c.toUpperCase());
}

// Closing lines, by the same five angles (the CTA row of the roadmap),
// reworded for a local business. {word} = the one word they comment or text.
export const CTA_ANGLES = [
  { id: "possible", name: "What's possible", say: "Pairs with a What's possible hook: invite them to start.", hooks: [
    "Ready to trade {pain} for {want}? Comment {word} and I'll message you.",
    "Want {want}? Stop in this week and ask for me.",
    "Send us a message with {word} and we'll get you started.",
  ] },
  { id: "know", name: "Show you know", say: "Pairs with a teaching hook: start a conversation.", hooks: [
    "Agree or disagree? Tell me in the comments.",
    "Got a question about {thing}? Ask it below and I'll answer.",
    "Save this for the next time {pain} shows up.",
    "Follow for more on {thing}.",
  ] },
  { id: "wait", name: "Why wait?", say: "Pairs with a Why wait? hook: one clear next step, today.",
    hooks: [
    "Done putting up with {pain}? Comment {word} and I'll help you get started.",
    "Call or text us today. It takes two minutes.",
    "Book this week and we'll get you in before the rush.",
  ] },
  { id: "proof", name: "Proof", say: "Pairs with a customer story: offer them the same result.", hooks: [
    "Want the same result? Comment {word} and I'll send you the details.",
    "You could be our next before and after. Message us.",
    "Come see why people keep coming back.",
  ] },
  { id: "human", name: "Be human", say: "Pairs with a personal story: ask for a small reaction.", hooks: [
    "Been there too? Drop a 🙌 below.",
    "Tell me your story in the comments.",
    "Tag someone who needs to hear this.",
    "Stop in and say hi. I'm usually the one behind the counter.",
  ] },
];
export const CTA_BLANKS = [...HOOK_BLANKS, { id: "word", label: "The word they comment or text", ph: "ROOF · CAKE · INFO", empty: "[WORD]" }];
