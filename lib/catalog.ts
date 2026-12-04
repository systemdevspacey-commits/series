export const genres = [
  "Romance",
  "Suspense",
  "Drama",
  "Mistério",
  "Fantasia",
  "Ficção científica",
];
export type Episode = { title: string; src: string };
export type Series = {
  id: string;
  title: string;
  genre: string;
  synopsis: string;
  cover: string;
  access: string;
  price: number;
  count: number;
  status?: string;
  owner?: string;
  created?: number;
};
export const originals: Series[] = [
  [
    "ecos",
    "Ecos da Meia-Noite",
    "Suspense",
    "Um telefonema impossível une dois desconhecidos nas ruas de Seul. A cada meia-noite, um novo segredo vem à tona.",
    "hero",
  ],
  [
    "entre",
    "Entre Dois Destinos",
    "Romance",
    "Uma carta esquecida na estação aproxima duas vidas que sempre passaram pelo mesmo lugar.",
    "romance",
  ],
  [
    "pacto",
    "Pacto de Sangue",
    "Drama",
    "Depois de anos em silêncio, a herdeira de uma família poderosa volta para cobrar uma promessa.",
    "revenge",
  ],
  [
    "ultimo",
    "O Último Sinal",
    "Mistério",
    "Um rádio fora de sintonia transmite as últimas palavras de uma mulher desaparecida.",
    "thriller",
  ],
  [
    "coroa",
    "A Coroa de Jade",
    "Fantasia",
    "Uma jovem escriba descobre que o destino do reino está escondido em uma joia do palácio.",
    "royal",
  ],
  [
    "segredo",
    "Nosso Segredo",
    "Romance",
    "Um encontro escondido, uma fotografia e uma escolha que pode mudar tudo.",
    "forbidden",
  ],
  [
    "amanha",
    "Depois de Amanhã",
    "Ficção científica",
    "Numa cidade que vende memórias, uma mensageira encontra um fragmento do próprio futuro.",
    "dystopia",
  ],
].map(([id, title, genre, synopsis, art]) => ({
  id,
  title,
  genre,
  synopsis,
  cover: "/art/" + art + ".webp",
  count: 3,
  access: "free",
  price: 0,
}));
export const episodeNames: Record<string, string[]> = {
  ecos: ["A ligação", "O outro lado", "Antes do amanhecer"],
  entre: ["A plataforma", "O envelope", "O reencontro"],
  pacto: ["A herança", "A testemunha", "O acerto"],
  ultimo: ["O ruído", "A frequência", "A resposta"],
  coroa: ["O selo", "O jardim", "A escolha"],
  segredo: ["O retrato", "A carta", "O encontro"],
  amanha: ["A entrega", "A memória", "O amanhã"],
};
export function originalEpisodes(id: string): Episode[] {
  return (episodeNames[id] || []).map((title, i) => ({
    title,
    src: "/films/" + id + "-" + (i + 1) + ".mp4",
  }));
}
export type Campaign = {
  name: string;
  image: string;
  url: string;
  series: string;
};
export const defaults = {
  plus: 1490,
  premium: 2490,
  share: 50,
  gateway: "",
  asaasSandbox: true,
  googleClient: "",
  googleSlot: "",
  ads: [] as Campaign[],
};
export type Settings = typeof defaults;
export type Progress = {
  series: string;
  episode: number;
  seconds: number;
  updated: number;
};
export const currency = (n: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    n / 100,
  );
export const planNames: Record<string, string> = {
  free: "Gratuito",
  plus: "Plus",
  premium: "Premium",
};
