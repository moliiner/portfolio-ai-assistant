/**
 * Renders the fictional portfolio from the example JSON files. The English one is the content
 * the assistant answers from; the others are its translations (`npm run translate`).
 */
const STRINGS = {
  en: {
    demoNote: 'Demo: Alex Rivera is fictional, the assistant is real.',
    source: 'Source code',
    theme: 'Switch between light and dark',
    open: 'Ask the AI about Alex',
    file: 'See the data behind this page',
    timeline: 'Career timeline',
    present: 'present',
    experience: 'Experience',
    projects: 'Projects',
    education: 'Education and certificates',
    skills: 'Skills',
    askExperience: 'What did Alex improve at Nimbus Labs?',
    askProjects: 'Does TrailMate work without a connection?',
    missing: 'Now ask about something that isn’t on this page. The assistant should say so.',
    askSkills: 'Does Alex know Kubernetes?',
    install: 'Add it to your site',
    installText:
      'One script tag. The assistant answers from a JSON file with your portfolio and follows your site’s colour, language and theme.',
    guide: 'Read the setup guide',
  },
  es: {
    demoNote: 'Demo: Alex Rivera es un perfil ficticio, el asistente es real.',
    source: 'Código fuente',
    theme: 'Cambiar entre claro y oscuro',
    open: 'Pregunta a la IA sobre Alex',
    file: 'Ver los datos de esta página',
    timeline: 'Cronología profesional',
    present: 'actualidad',
    experience: 'Experiencia',
    projects: 'Proyectos',
    education: 'Formación y certificados',
    skills: 'Habilidades',
    askExperience: '¿Qué mejoró Alex en Nimbus Labs?',
    askProjects: '¿TrailMate funciona sin conexión?',
    missing: 'Ahora pregunta por algo que no está en esta página. El asistente debería decirlo.',
    askSkills: '¿Alex sabe usar Kubernetes?',
    install: 'Añádelo a tu web',
    installText:
      'Una etiqueta script. El asistente responde a partir de un archivo JSON con tu portfolio y sigue el color, el idioma y el tema de tu web.',
    guide: 'Leer la guía de instalación',
  },
  ko: {
    demoNote: '데모: Alex Rivera는 가상의 인물이며, 어시스턴트는 실제로 작동합니다.',
    source: '소스 코드',
    theme: '밝은 화면과 어두운 화면 전환',
    open: 'AI에게 Alex에 대해 질문하기',
    file: '이 페이지의 데이터 보기',
    timeline: '경력 연표',
    present: '현재',
    experience: '경력',
    projects: '프로젝트',
    education: '학력 및 자격증',
    skills: '기술',
    askExperience: 'Alex는 Nimbus Labs에서 무엇을 개선했나요?',
    askProjects: 'TrailMate는 오프라인에서도 작동하나요?',
    missing: '이 페이지에 없는 내용도 질문해 보세요. 어시스턴트는 정보가 없다고 답해야 합니다.',
    askSkills: 'Alex는 Kubernetes를 다룰 수 있나요?',
    install: '내 사이트에 추가하기',
    installText:
      '스크립트 태그 하나면 됩니다. 어시스턴트는 포트폴리오를 담은 JSON 파일을 바탕으로 답변하고, 사이트의 색상과 언어, 테마를 따릅니다.',
    guide: '설치 안내 보기',
  },
  ja: {
    demoNote: 'デモ：Alex Riveraは架空の人物ですが、アシスタントは実際に動作します。',
    source: 'ソースコード',
    theme: 'ライトとダークを切り替える',
    open: 'AIにAlexについて質問する',
    file: 'このページのデータを見る',
    timeline: '経歴の年表',
    present: '現在',
    experience: '職務経歴',
    projects: 'プロジェクト',
    education: '学歴・資格',
    skills: 'スキル',
    askExperience: 'AlexはNimbus Labsで何を改善しましたか？',
    askProjects: 'TrailMateはオフラインでも使えますか？',
    missing:
      'このページにない内容も質問してみてください。アシスタントは情報がないと答えるはずです。',
    askSkills: 'AlexはKubernetesを使えますか？',
    install: '自分のサイトに追加する',
    installText:
      'scriptタグを1つ追加するだけです。アシスタントはポートフォリオのJSONファイルをもとに回答し、サイトの色、言語、テーマに合わせて表示されます。',
    guide: '導入ガイドを読む',
  },
};

const root = document.documentElement;
const $ = (id) => document.getElementById(id);

/** Creates an element. Children are nodes or plain text, never HTML. */
function h(tag, props, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

/** "2024-02" → 2024.08. A plain year is its start, or its end when `end` is set. */
function toYears(date, end = false) {
  const [year, month] = date.split('-').map(Number);
  if (!month) return year + (end ? 1 : 0);
  return year + (end ? month : month - 1) / 12;
}

function formatDate(date) {
  if (!date.includes('-')) return date;
  return new Intl.DateTimeFormat(root.lang, {
    year: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${date}-01T00:00Z`));
}

const formatRange = (start, end) =>
  `${formatDate(start)} – ${end ? formatDate(end) : STRINGS[root.lang].present}`;

const company = (job) => job.company.replace(' (fictional)', '');

function renderTimeline(content) {
  const today = new Date();
  const now = today.getUTCFullYear() + today.getUTCMonth() / 12;
  const items = [
    ...content.education.map((e) => ({ name: e.degree, start: e.start, end: e.end })),
    ...content.experience.map((e) => ({
      name: company(e),
      start: e.start,
      end: e.end,
      kind: e.end ? 'work' : 'work now',
    })),
    ...content.projects.map((p) => ({ name: p.name, start: p.year, end: p.year })),
    ...content.certifications.map((c) => ({ name: c.name, start: c.date, end: c.date })),
  ].sort((a, b) => toYears(a.start) - toYears(b.start));

  const first = Math.floor(toYears(items[0].start));
  const years = Math.floor(now) + 1 - first;
  const percent = (value) => `${((value - first) / years) * 100}%`;

  const rows = items.map(({ name, start, end, kind = '' }) => {
    const bar = h('i', { className: kind });
    const from = toYears(start);
    bar.style.left = percent(from);
    bar.style.width = percent(first + (end ? toYears(end, true) : now) - from);
    const dates = start === end ? formatDate(start) : formatRange(start, end);
    return h(
      'li',
      { title: dates },
      h('span', {}, name),
      h('span', { className: 'track', role: 'img', ariaLabel: dates }, bar),
    );
  });
  const labels = Array.from({ length: years }, (_, i) => h('span', {}, String(first + i)));
  const axis = h('li', { className: 'axis', ariaHidden: 'true' });
  axis.append(h('span', {}), h('span', { className: 'track' }, ...labels));

  $('timeline').style.setProperty('--years', years);
  $('timeline').replaceChildren(axis, ...rows);
}

function entry({ title, meta, text, highlights = [], stack = [] }) {
  const node = h('article', { className: 'entry' }, h('h3', {}, title));
  if (meta) node.append(h('p', { className: 'meta' }, meta));
  if (text) node.append(h('p', {}, text));
  if (highlights.length) node.append(h('ul', {}, ...highlights.map((item) => h('li', {}, item))));
  if (stack.length) node.append(h('p', { className: 'stack' }, stack.join(', ')));
  return node;
}

function render(content) {
  const { profile } = content;
  $('headline').textContent = profile.headline;
  $('facts').replaceChildren(profile.location, h('br'), profile.availability);
  renderTimeline(content);

  $('experience').replaceChildren(
    ...content.experience.map((job) =>
      entry({
        title: job.role,
        meta: `${company(job)}, ${formatRange(job.start, job.end)}`,
        text: job.summary,
        highlights: job.highlights,
        stack: job.stack,
      }),
    ),
  );
  $('projects').replaceChildren(
    ...content.projects.map((project) =>
      entry({
        title: project.name,
        meta: project.year,
        text: project.description,
        highlights: project.highlights,
        stack: project.stack,
      }),
    ),
  );
  $('education').replaceChildren(
    ...content.education.map((study) =>
      entry({
        title: study.degree,
        meta: `${study.institution}, ${formatRange(study.start, study.end)}`,
        text: study.summary,
      }),
    ),
    ...content.certifications.map((certificate) =>
      entry({
        title: certificate.name,
        meta: `${certificate.issuer}, ${formatDate(certificate.date)}`,
      }),
    ),
  );
  $('skills').replaceChildren(
    ...content.skills.map(({ category, items }) =>
      h('div', {}, h('dt', {}, category), h('dd', {}, items.join(', '))),
    ),
  );
}

const fontsLoaded = new Set();
function loadFont(lang) {
  const family = { ko: 'ibm-plex-sans-kr', ja: 'ibm-plex-sans-jp' }[lang];
  if (!family || fontsLoaded.has(lang)) return;
  fontsLoaded.add(lang);
  for (const weight of [400, 600]) {
    const href = `https://cdn.jsdelivr.net/npm/@fontsource/${family}@5/${weight}.css`;
    document.head.append(h('link', { rel: 'stylesheet', href }));
  }
}

async function setLanguage(lang) {
  root.lang = lang;
  loadFont(lang);
  for (const node of document.querySelectorAll('[data-t]')) {
    node.textContent = STRINGS[lang][node.dataset.t];
  }
  for (const node of document.querySelectorAll('[data-t-label]')) {
    node.ariaLabel = STRINGS[lang][node.dataset.tLabel];
  }
  for (const button of document.querySelectorAll('[data-lang][lang]')) {
    button.ariaPressed = String(button.dataset.lang === lang);
  }
  const file = `/examples/content.example${lang === 'en' ? '' : `.${lang}`}.json`;
  $('file').href = file;
  const content = await (await fetch(file)).json();
  if (root.lang === lang) render(content); // the visitor may have switched again meanwhile
}

for (const button of document.querySelectorAll('.controls [data-lang]')) {
  button.addEventListener('click', () => {
    void setLanguage(button.dataset.lang);
    window.PortfolioAssistant?.setLanguage(button.dataset.lang);
  });
}
$('theme').addEventListener('click', () => {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  window.PortfolioAssistant?.setTheme(root.dataset.theme);
});
$('open').addEventListener('click', () => window.PortfolioAssistant?.open());
for (const button of document.querySelectorAll('.ask')) {
  button.addEventListener('click', () => window.PortfolioAssistant?.ask(button.textContent));
}

void setLanguage(root.lang);
