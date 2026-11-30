/* ==========================================================
   script.js — comportamento (eventos e estado) + busca dos dados na API.
   A estrutura da página está no index.html; matérias, projetos e
   reflexões vêm do back-end (GET /api/materias, /api/projetos, /api/reflexoes).
   ========================================================== */

/* ---------- 0. Endereço da API (veja <meta name="api-base"> no index.html) ---------- */
const API = (document.querySelector('meta[name="api-base"]')?.content || "").replace(/\/$/, "");

async function buscar(rota) {
  const resposta = await fetch(`${API}/api/${rota}`);
  if (!resposta.ok) throw new Error(`Erro ${resposta.status} em /api/${rota}`);
  return resposta.json();
}

// Cria um elemento com texto (textContent: o texto vindo da API nunca vira HTML)
function criar(tag, texto, classe) {
  const el = document.createElement(tag);
  if (texto !== undefined) el.textContent = texto;
  if (classe) el.className = classe;
  return el;
}

function avisoErro(texto) {
  return criar("p", texto, "vazio-txt");
}

/* ---------- 1. Menu no celular ---------- */
const botaoMenu = document.getElementById("bg");
const menu = document.getElementById("nav");

function alternarMenu(aberto) {
  menu.classList.toggle("on", aberto);
  botaoMenu.setAttribute("aria-expanded", aberto);
}
botaoMenu.addEventListener("click", () => alternarMenu(!menu.classList.contains("on")));
menu.addEventListener("click", () => alternarMenu(false)); // fecha ao escolher um link
document.addEventListener("keydown", (e) => { if (e.key === "Escape") alternarMenu(false); });
document.addEventListener("click", (e) => {
  if (!menu.contains(e.target) && !botaoMenu.contains(e.target)) alternarMenu(false);
});

/* ---------- 2. Foto que não carrega: some sem deixar aviso na página ---------- */
document.addEventListener("error", (e) => {
  if (e.target.tagName !== "IMG") return;
  const galeria = e.target.closest(".fotos");
  e.target.remove();
  if (galeria && !galeria.children.length) galeria.remove(); // projeto sem fotos: não deixa espaço vazio
  else if (!galeria) console.warn("Imagem não encontrada:", e.target.getAttribute("src"));
}, true); // "true" captura o erro de carregamento, que não sobe pela página

/* ---------- 3. Janelas das matérias (dados de GET /api/materias) ---------- */
// Mostra o painel do bimestre n e marca a aba correspondente
function mostrarAba(janela, n) {
  janela.querySelectorAll("[data-aba]").forEach((aba) => {
    const ativa = aba.dataset.aba === String(n);
    aba.classList.toggle("on", ativa);
    aba.setAttribute("aria-selected", ativa);
  });
  janela.querySelectorAll("[data-painel]").forEach((painel) => {
    painel.hidden = painel.dataset.painel !== String(n);
  });
}

// Escreve o conteúdo de um bimestre: [ { titulo, perguntas: [ { pergunta, resposta } ] } ]
// "resposta" pode ser um texto (parágrafos separados por linha em branco) ou uma lista de itens
function preencherPainel(painel, blocos) {
  blocos.forEach((bloco) => {
    if (bloco.titulo) painel.append(criar("h4", bloco.titulo));
    bloco.perguntas.forEach(({ pergunta, resposta }) => {
      if (pergunta) {
        const rotulo = criar("p");
        rotulo.append(criar("strong", pergunta));
        painel.append(rotulo);
      }
      if (Array.isArray(resposta)) {
        const lista = criar("ul");
        resposta.forEach((item) => lista.append(criar("li", item)));
        painel.append(lista);
      } else if (resposta) {
        resposta.split("\n\n").forEach((paragrafo) => painel.append(criar("p", paragrafo)));
      }
    });
  });
}

// Monta a <dialog> de uma matéria
function criarJanela(materia, indice) {
  const janela = criar("dialog");
  janela.id = `mat-${indice}`;
  janela.setAttribute("aria-labelledby", `mat-${indice}-t`);

  const fechar = criar("button", "×", "fecha");
  fechar.type = "button";
  fechar.setAttribute("aria-label", "Fechar");

  const titulo = criar("h3", materia.nome);
  titulo.id = `mat-${indice}-t`;

  const abas = criar("div", undefined, "abas");
  abas.setAttribute("role", "tablist");
  janela.append(fechar, titulo);
  janela.append(abas);

  Object.keys(materia.bimestres).sort((a, b) => a - b).forEach((numero, i) => {
    const aba = criar("button", `${numero}º bim.`);
    aba.type = "button";
    aba.setAttribute("role", "tab");
    aba.dataset.aba = i;
    if (i === 0) aba.className = "on";
    abas.append(aba);

    const painel = criar("div", undefined, "painel");
    painel.dataset.painel = i;
    painel.hidden = i !== 0;
    preencherPainel(painel, materia.bimestres[numero]);
    janela.append(painel);
  });

  janela.addEventListener("click", (e) => {
    const aba = e.target.closest("[data-aba]");
    if (aba) mostrarAba(janela, aba.dataset.aba);        // troca de bimestre
    const r = janela.getBoundingClientRect();
    const foraDaJanela = e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    if (e.target.closest(".fecha") || (e.target === janela && foraDaJanela)) janela.close(); // botão × ou clique no fundo
  });

  return janela;
}

// Clique no card da matéria: abre a janela sempre no 1º bimestre
document.querySelectorAll(".mat[data-janela]").forEach((card) => {
  card.addEventListener("click", () => {
    const janela = document.getElementById(card.dataset.janela);
    if (!janela) return; // dados ainda não chegaram da API
    mostrarAba(janela, 0);
    janela.showModal();
  });
});

async function carregarMaterias() {
  try {
    const materias = await buscar("materias");
    document.getElementById("modais").replaceChildren(...materias.map(criarJanela));
  } catch (erro) {
    console.error(erro);
    document.querySelector("#materias .grade").after(avisoErro("Não foi possível carregar o conteúdo das matérias. Confira se o servidor está ligado."));
  }
}

/* ---------- 3b. Projetos (dados de GET /api/projetos) ---------- */
function criarProjeto(projeto) {
  const artigo = criar("article", undefined, "proj");

  const fotos = projeto.evidencias.filter((e) => e.imagem);
  if (fotos.length) {
    const galeria = criar("div", undefined, "fotos");
    fotos.forEach((e) => {
      const img = criar("img");
      img.src = e.imagem;
      img.alt = e.legenda || "";
      img.loading = "lazy";
      galeria.append(img);
    });
    artigo.append(galeria);
  }

  artigo.append(criar("h3", projeto.nome));
  if (projeto.pergunta) artigo.append(criar("p", projeto.pergunta, "meta"));
  artigo.append(criar("p", projeto.descricao));

  const papel = criar("p");
  papel.append(criar("strong", "Meu papel:"), ` ${projeto.atuacao}`);
  artigo.append(papel);

  return artigo;
}

async function carregarProjetos() {
  const alvo = document.getElementById("lista-projetos");
  try {
    const projetos = await buscar("projetos");
    alvo.replaceChildren(...projetos.map(criarProjeto));
  } catch (erro) {
    console.error(erro);
    alvo.replaceChildren(avisoErro("Não foi possível carregar os projetos. Confira se o servidor está ligado."));
  }
}

/* ---------- 3c. Reflexões (dados de GET /api/reflexoes) ---------- */
// Cada bloco do index.html (data-reflexao="0", "1", "2") recebe a reflexão de mesma posição
async function carregarReflexoes() {
  const blocos = document.querySelectorAll("[data-reflexao]");
  try {
    const reflexoes = await buscar("reflexoes");
    blocos.forEach((bloco) => {
      const reflexao = reflexoes[bloco.dataset.reflexao];
      bloco.replaceChildren();
      if (!reflexao) return;
      reflexao.itens.forEach((item) => {
        if (item.rotulo) {
          const caixa = criar("div");
          caixa.append(criar("h3", item.rotulo), criar("p", item.texto));
          bloco.append(caixa);
        } else {
          bloco.append(criar("p", item.texto));
        }
      });
    });
  } catch (erro) {
    console.error(erro);
    blocos.forEach((bloco) => bloco.replaceChildren(avisoErro("Não foi possível carregar esta seção. Confira se o servidor está ligado.")));
  }
}

carregarMaterias();
carregarProjetos();
carregarReflexoes();

/* ---------- 4. Vídeos: troca o link pelo player correspondente ---------- */
function criarPlayer(url) {
  let m;
  let el;
  if ((m = url.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/))) {
    el = document.createElement("iframe");
    el.src = "https://www.youtube.com/embed/" + m[1];
    el.allowFullscreen = true;
    el.loading = "lazy";
    el.title = "Vídeo do portfólio";
  } else if ((m = url.match(/vimeo\.com\/(\d+)/))) {
    el = document.createElement("iframe");
    el.src = "https://player.vimeo.com/video/" + m[1];
    el.allowFullscreen = true;
    el.loading = "lazy";
    el.title = "Vídeo do portfólio";
  } else {
    el = document.createElement("video"); // arquivo local (.mp4 em assets/)
    el.src = url;
    el.controls = true;
  }
  return el;
}

const videos = document.querySelectorAll(".vid[data-video]");
videos.forEach((bloco) => bloco.querySelector("a").replaceWith(criarPlayer(bloco.dataset.video)));
document.getElementById("videos-vazio").hidden = videos.length > 0; // esconde o aviso se houver vídeos
