# Padrões Globais de Mortalidade

Dashboard em React + Vite, preparado para publicação na Vercel.

## 1. Requisitos

- Node.js 20 ou superior
- npm
- Arquivo CSV do dataset Kaggle: [Causes of Death Around the World](https://www.kaggle.com/datasets/iamsouravbanerjee/cause-of-deaths-around-the-world)

## 2. Executar localmente

```bash
npm install
npm run dev
```

Abra o endereço local informado pelo Vite (normalmente http://localhost:5173).

## 3. Carregar os dados

Na aplicação, clique em **Carregar dataset** e selecione o CSV baixado do Kaggle.

O importador espera:
- Uma coluna de país (por exemplo `Country`);
- Uma coluna de ano (por exemplo `Year`);
- Colunas numéricas para as causas de morte.

Os gráficos, indicadores, rankings e a análise de anomalias são calculados a partir do CSV importado no navegador. O arquivo não é enviado a um servidor.

## 4. Publicar na Vercel

1. Crie um repositório no GitHub e envie todos os arquivos deste projeto.
2. Entre em https://vercel.com/new e importe o repositório.
3. A Vercel detecta o Vite automaticamente.
4. Use `npm run build` como comando de build e `dist` como diretório de saída, se solicitado.
5. Clique em Deploy.

Também é possível publicar pela CLI:

```bash
npm install
npm run build
npx vercel
```

## 5. Como a detecção funciona

Para cada combinação país/causa, cada ano é comparado com os demais anos da série. A aplicação calcula Z-score e sinaliza valores com `|Z| >= 2.5`. A variação percentual anual também é apresentada.

Este é um mecanismo exploratório inicial. Em análises futuras, recomenda-se comparar com média móvel, IQR, taxas por população e modelos robustos para tendências e séries curtas.

## 6. Eventos históricos

O evento de Tohoku (Japão, 2011) está documentado na seção **Eventos históricos**:
- Agência Nacional de Polícia do Japão, White Paper 2011: https://www.npa.go.jp/hakusyo/h23/english/White_Paper_2011.pdf
- Estudo epidemiológico: https://pmc.ncbi.nlm.nih.gov/articles/PMC3700238/

O percentual de 92,4% é referente aos corpos examinados nas províncias de Iwate, Miyagi e Fukushima; não deve ser confundido com os valores anuais do dataset global.

## Observações metodológicas importantes

- O total de óbitos não é uma taxa de mortalidade nem risco individual.
- Uma anomalia estatística não comprova erro nem identifica sua causa.
- Coincidência de país e ano com um evento não comprova causalidade.
- O dataset tem cobertura temporal e classificação próprias; conferir a documentação antes de apresentar conclusões.
