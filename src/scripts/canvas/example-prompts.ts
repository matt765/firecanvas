interface Brief {
  text: (slug: string) => string;
  mobile: boolean;
}

const BRIEFS: Brief[] = [
  {
    text: (slug) =>
      `Create 8 landing pages for a meal-kit delivery startup, project \`${slug}\` in FireCanvas. Each a different visual direction.`,
    mobile: false,
  },
  {
    text: (slug) =>
      `Make 5 homepages for an architecture studio, project \`${slug}\` in FireCanvas, from quiet and editorial to bold and graphic.`,
    mobile: false,
  },
  {
    text: (slug) =>
      `Design 6 home screens for a casual puzzle game for phones, project \`${slug}\` in FireCanvas. Bright, playful, each with its own art direction.`,
    mobile: true,
  },
  {
    text: (slug) =>
      `Create 6 admin dashboards for an online shop with orders, revenue and stock, project \`${slug}\` in FireCanvas. Realistic sample data.`,
    mobile: false,
  },
  {
    text: (slug) =>
      `Make 6 pricing pages for a project management SaaS, project \`${slug}\` in FireCanvas, each with a different layout of the plans.`,
    mobile: false,
  },
  {
    text: (slug) =>
      `Make 5 dashboard screens for a health app that tracks sleep, water and steps, project \`${slug}\` in FireCanvas. Calm and easy to read.`,
    mobile: true,
  },
  {
    text: (slug) =>
      `Create 5 websites for a neighbourhood restaurant with a menu and table booking, project \`${slug}\` in FireCanvas.`,
    mobile: false,
  },
  {
    text: (slug) =>
      `Design 6 search results pages for a hotel booking site with filters and a map, project \`${slug}\` in FireCanvas.`,
    mobile: false,
  },
  {
    text: (slug) =>
      `Design 6 screens for a personal finance app: balance, spending by category and a savings goal. Project \`${slug}\` in FireCanvas.`,
    mobile: true,
  },
  {
    text: (slug) =>
      `Create 6 event pages for a music festival with the line-up and tickets, project \`${slug}\` in FireCanvas. Loud and expressive.`,
    mobile: false,
  },
  {
    text: (slug) =>
      `Make 5 homepages for an online language school for kids, project \`${slug}\` in FireCanvas. Friendly and colourful.`,
    mobile: false,
  },
  {
    text: (slug) =>
      `Design 6 workout screens for a fitness app with a timer, sets and progress, project \`${slug}\` in FireCanvas.`,
    mobile: true,
  },
  {
    text: (slug) =>
      `Create 5 product pages for a smart thermostat, project \`${slug}\` in FireCanvas, each showing the product in a different way.`,
    mobile: false,
  },
  {
    text: (slug) =>
      `Make 6 landing pages for a meditation app, project \`${slug}\` in FireCanvas. Each a different first impression.`,
    mobile: false,
  },
  {
    text: (slug) =>
      `Design 6 "now playing" screens for a music streaming app, project \`${slug}\` in FireCanvas. Each a distinct mood.`,
    mobile: true,
  },
];

export const randomPromptIndex = () => {
  return Math.floor(Math.random() * BRIEFS.length);
};

/** One example prompt, told which page it goes to and that a mobile project wants phone screens. */
export const examplePrompt = (
  index: number,
  slug: string,
  pageName: string,
  isMobile: boolean,
) => {
  const brief = BRIEFS[index % BRIEFS.length];
  const page = pageName ? ` They go to the "${pageName}" page.` : "";
  const mobile =
    isMobile && !brief.mobile ? " Make them mobile app screens." : "";
  return brief.text(slug) + page + mobile;
};
