import React, { useMemo, useRef, useState } from "react";
import Papa from "papaparse";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart,
  Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis
} from "recharts";
import {
  Activity, AlertTriangle, ArrowDownRight, ArrowUpRight, BarChart3,
  BookOpen, ChevronDown, CircleHelp, Database, FileUp, Globe2, Info,
  Menu, Search, ShieldCheck, SlidersHorizontal, Sparkles, Waves, X
} from "lucide-react";

const historicalEvents = [
  {
    id: "japan-2011",
    country: "Japan",
    year: 2011,
    title: "Terremoto e tsunami de Tohoku",
    category: "Desastre natural",
    date: "11 de março de 2011",
    description: "Um terremoto de magnitude 9,0 ao largo da costa nordeste do Japão gerou um tsunami que atingiu comunidades costeiras. O evento provocou milhares de mortes e deslocamentos.",
    evidence: "A Agência Nacional de Polícia do Japão informou que, entre 13.135 corpos examinados nas províncias de Iwate, Miyagi e Fukushima no primeiro mês, 92,4% tiveram afogamento identificado como causa da morte.",
    note: "O percentual de 92,4% refere-se aos corpos examinados nas três províncias e não é um valor extraído da série anual global de mortalidade. A categoria estatística “afogamento” não identifica, por si só, a causa ambiental de cada morte.",
    sources: [
      { label: "National Police Agency — White Paper 2011", url: "https://www.npa.go.jp/hakusyo/h23/english/White_Paper_2011.pdf" },
      { label: "Mortality in the 2011 Tsunami in Japan — estudo epidemiológico", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC3700238/" }
    ]
  }
];

const palette = ["#63d6c5", "#7399ff", "#f4b860", "#bb91f2", "#f17d83", "#7cc4ee"];
const fmt = (n) => Number(n || 0).toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const normalize = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
const findColumn = (headers, patterns) => headers.find(h => patterns.some(p => normalize(h) === normalize(p) || normalize(h).includes(normalize(p))));

function parseDataset(file, onDone, onError) {
  Papa.parse(file, {
    header: true, skipEmptyLines: true, dynamicTyping: true,
    complete: ({ data, meta }) => {
      const headers = meta.fields || Object.keys(data[0] || {});
      const countryCol = findColumn(headers, ["country", "entity", "pais", "país"]);
      const yearCol = findColumn(headers, ["year", "ano"]);
      const codeCol = findColumn(headers, ["code", "codigo", "iso code"]);
      if (!countryCol || !yearCol) {
        onError("Não encontrei as colunas de país e ano. Verifique se o arquivo CSV é o dataset esperado.");
        return;
      }
      const causeCols = headers.filter(h => h !== countryCol && h !== yearCol && h !== codeCol &&
        !["population", "continents", "region"].includes(normalize(h)) &&
        data.some(row => row[h] !== null && row[h] !== "" && Number.isFinite(Number(row[h]))));
      if (!causeCols.length) {
        onError("Não encontrei colunas numéricas de causas de morte no arquivo.");
        return;
      }
      const rows = data.map(row => ({
        country: String(row[countryCol] ?? "").trim(),
        year: Number(row[yearCol]),
        code: codeCol ? String(row[codeCol] ?? "") : "",
        values: Object.fromEntries(causeCols.map(c => [c, Number(row[c])]))
      })).filter(r => r.country && Number.isFinite(r.year));
      onDone({ rows, causes: causeCols, fileName: file.name });
    },
    error: () => onError("Não foi possível ler o CSV.")
  });
}

function calcAnomalies(rows, causes, country, cause) {
  const series = rows.filter(r => r.country === country && Number.isFinite(r.values[cause]))
    .sort((a,b) => a.year-b.year);
  if (series.length < 5) return [];
  return series.map((r, i) => {
    const baseline = series.filter(x => x.year !== r.year).map(x => x.values[cause]);
    const mean = baseline.reduce((a,b)=>a+b,0) / baseline.length;
    const sd = Math.sqrt(baseline.reduce((a,b)=>a+Math.pow(b-mean,2),0) / baseline.length);
    const z = sd ? (r.values[cause]-mean)/sd : 0;
    const prev = series[i-1]?.values[cause];
    const change = prev ? ((r.values[cause]-prev)/Math.abs(prev))*100 : null;
    return { year: r.year, value: r.values[cause], mean, z, change, anomaly: Math.abs(z) >= 2.5 };
  });
}

function App() {
  const fileRef = useRef(null);
  const [dataset, setDataset] = useState(null);
  const [error, setError] = useState("");
  const [active, setActive] = useState("overview");
  const [country, setCountry] = useState("");
  const [cause, setCause] = useState("");
  const [yearFrom, setYearFrom] = useState("1990");
  const [yearTo, setYearTo] = useState("2019");
  const [search, setSearch] = useState("");
  const [selectedEvent, setSelectedEvent] = useState(historicalEvents[0]);
  const [mobileNav, setMobileNav] = useState(false);

  const countries = useMemo(() => dataset ? [...new Set(dataset.rows.map(r=>r.country))].sort() : [], [dataset]);
  const selectedCountry = country || countries[0] || "";
  const selectedCause = cause || dataset?.causes?.[0] || "";
  const years = useMemo(() => dataset ? dataset.rows.map(r=>r.year) : [], [dataset]);
  const minYear = years.length ? Math.min(...years) : 1990;
  const maxYear = years.length ? Math.max(...years) : 2019;

  const filtered = useMemo(() => {
    if (!dataset) return [];
    return dataset.rows.filter(r => r.country === selectedCountry && r.year >= Number(yearFrom) && r.year <= Number(yearTo));
  }, [dataset, selectedCountry, yearFrom, yearTo]);

  const series = useMemo(() => filtered.sort((a,b)=>a.year-b.year).map(r=>({
    year: r.year, deaths: r.values[selectedCause] || 0
  })), [filtered, selectedCause]);

  const anomalies = useMemo(() => dataset ? calcAnomalies(dataset.rows, dataset.causes, selectedCountry, selectedCause)
    .filter(x=>x.year >= Number(yearFrom) && x.year <= Number(yearTo)) : [], [dataset, selectedCountry, selectedCause, yearFrom, yearTo]);

  const totalDeaths = series.reduce((s,r)=>s+r.deaths,0);
  const latest = series.at(-1);
  const first = series[0];
  const change = first && latest && first.deaths ? ((latest.deaths-first.deaths)/first.deaths)*100 : null;
  const anomalyCount = anomalies.filter(a=>a.anomaly).length;

  const topCauses = useMemo(() => {
    if (!dataset) return [];
    return dataset.causes.map(c=>({ cause:c, total: dataset.rows.filter(r=>r.country===selectedCountry && r.year>=Number(yearFrom) && r.year<=Number(yearTo)).reduce((s,r)=>s+(r.values[c]||0),0) }))
      .sort((a,b)=>b.total-a.total).slice(0,7);
  }, [dataset, selectedCountry, yearFrom, yearTo]);

  const globalCountries = useMemo(() => {
    if (!dataset) return [];
    return countries.map(c=>({country:c, total:dataset.rows.filter(r=>r.country===c && r.year>=Number(yearFrom) && r.year<=Number(yearTo)).reduce((s,r)=>s+(r.values[selectedCause]||0),0)}))
      .sort((a,b)=>b.total-a.total).slice(0,8);
  }, [dataset, countries, selectedCause, yearFrom, yearTo]);

  function handleFile(file) {
    if (!file) return;
    setError("");
    parseDataset(file, result => {
      setDataset(result);
      setCountry("");
      setCause("");
      const ys = result.rows.map(r=>r.year);
      setYearFrom(String(Math.min(...ys)));
      setYearTo(String(Math.max(...ys)));
      setActive("overview");
    }, setError);
  }

  const navItems = [
    { id:"overview", label:"Visão geral", icon:BarChart3 },
    { id:"explore", label:"Explorar dados", icon:Globe2 },
    { id:"anomalies", label:"Anomalias", icon:Activity },
    { id:"history", label:"Eventos históricos", icon:BookOpen },
    { id:"method", label:"Metodologia", icon:ShieldCheck }
  ];

  return <div className="app-shell">
    <aside className={`sidebar ${mobileNav ? "open" : ""}`}>
      <div className="brand">
        <div className="brand-mark"><Waves size={22}/></div>
        <div><strong>Padrões Globais</strong><span>DE MORTALIDADE</span></div>
        <button className="close-nav" onClick={()=>setMobileNav(false)}><X size={18}/></button>
      </div>
      <div className="side-label">PAINEL DE ANÁLISE</div>
      <nav>{navItems.map(item => {
        const Icon = item.icon;
        return <button key={item.id} className={`nav-item ${active===item.id?"selected":""}`} onClick={()=>{setActive(item.id);setMobileNav(false);}}>
          <Icon size={18}/><span>{item.label}</span>{item.id==="anomalies" && <i className="nav-dot"/>}
        </button>
      })}</nav>
      <div className="sidebar-bottom">
        <div className="source-card">
          <Database size={17}/>
          <div><b>Base de dados</b><span>{dataset ? dataset.fileName : "Aguardando arquivo CSV"}</span></div>
        </div>
        <button className="upload-side" onClick={()=>fileRef.current?.click()}><FileUp size={16}/> Importar dataset</button>
        <div className="side-foot">PROJETO DE ANÁLISE DE DADOS<br/>Versão 1.0 · 2026</div>
      </div>
    </aside>

    <main className="main-area">
      <header className="topbar">
        <button className="menu-btn" onClick={()=>setMobileNav(true)}><Menu size={20}/></button>
        <div className="breadcrumbs">Pesquisa de dados <span>/</span> <b>{navItems.find(n=>n.id===active)?.label}</b></div>
        <div className="top-actions">
          <span className="status"><i/> {dataset ? "Dataset carregado" : "Modo de configuração"}</span>
          <button className="icon-btn" title="Informações"><CircleHelp size={18}/></button>
        </div>
      </header>

      <div className="content">
        <div className="page-heading">
          <div>
            <div className="eyebrow">OBSERVATÓRIO DE SAÚDE GLOBAL <span>•</span> 1990—2019</div>
            <h1>{navItems.find(n=>n.id===active)?.label}</h1>
            <p>{active==="overview" ? "Uma leitura dos padrões, tendências e transformações da mortalidade no mundo." :
              active==="explore" ? "Investigue a evolução das causas de morte por país e período." :
              active==="anomalies" ? "Identifique variações estatisticamente incomuns nas séries históricas." :
              active==="history" ? "Contextualize os dados com acontecimentos documentados." :
              "Entenda as fontes, os critérios de análise e os limites de interpretação."}</p>
          </div>
          <button className="primary-btn" onClick={()=>fileRef.current?.click()}><FileUp size={16}/> {dataset ? "Trocar dataset" : "Carregar dataset"}</button>
          <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={e=>handleFile(e.target.files?.[0])}/>
        </div>

        {error && <div className="error-banner"><AlertTriangle size={17}/>{error}</div>}

        {!dataset && <section className="import-banner">
          <div className="import-icon"><Database size={23}/></div>
          <div className="import-copy"><b>Comece importando a base de mortalidade</b>
            <span>Carregue o arquivo CSV do dataset “Causes of Death Around the World”. Os gráficos e indicadores serão calculados a partir dos dados reais do arquivo.</span>
          </div>
          <button onClick={()=>fileRef.current?.click()}>Selecionar CSV <ArrowUpRight size={15}/></button>
        </section>}

        {active==="overview" && <Overview dataset={dataset} series={series} topCauses={topCauses} globalCountries={globalCountries} totalDeaths={totalDeaths} latest={latest} change={change} anomalyCount={anomalyCount} selectedCountry={selectedCountry} selectedCause={selectedCause} countries={countries} causes={dataset?.causes||[]} setCountry={setCountry} setCause={setCause} yearFrom={yearFrom} yearTo={yearTo} setYearFrom={setYearFrom} setYearTo={setYearTo} minYear={minYear} maxYear={maxYear}/>}
        {active==="explore" && <Explore dataset={dataset} countries={countries} selectedCountry={selectedCountry} setCountry={setCountry} causes={dataset?.causes||[]} selectedCause={selectedCause} setCause={setCause} series={series} topCauses={topCauses} yearFrom={yearFrom} yearTo={yearTo} setYearFrom={setYearFrom} setYearTo={setYearTo} minYear={minYear} maxYear={maxYear}/>}
        {active==="anomalies" && <Anomalies dataset={dataset} country={selectedCountry} setCountry={setCountry} countries={countries} cause={selectedCause} setCause={setCause} causes={dataset?.causes||[]} anomalies={anomalies} yearFrom={yearFrom} yearTo={yearTo} setYearFrom={setYearFrom} setYearTo={setYearTo} minYear={minYear} maxYear={maxYear}/>}
        {active==="history" && <History selectedEvent={selectedEvent} setSelectedEvent={setSelectedEvent}/>}
        {active==="method" && <Methodology/>}
        <footer className="footer"><span>PADRÕES GLOBAIS DE MORTALIDADE</span><span>Dados epidemiológicos exigem contexto. Correlação temporal não comprova causalidade.</span></footer>
      </div>
    </main>
  </div>;
}

function FilterBar({countries, country, setCountry, causes, cause, setCause, yearFrom, yearTo, setYearFrom, setYearTo, minYear, maxYear, showCause=true}) {
  return <div className="filter-bar">
    <div className="filter-title"><SlidersHorizontal size={16}/> FILTROS</div>
    <label>País<select value={country} onChange={e=>setCountry(e.target.value)}><option value="">Selecione país</option>{countries.map(c=><option key={c}>{c}</option>)}</select></label>
    {showCause && <label>Causa de morte<select value={cause} onChange={e=>setCause(e.target.value)}>{causes.map(c=><option key={c}>{c}</option>)}</select></label>}
    <label>Ano inicial<input type="number" min={minYear} max={maxYear} value={yearFrom} onChange={e=>setYearFrom(e.target.value)}/></label>
    <label>Ano final<input type="number" min={minYear} max={maxYear} value={yearTo} onChange={e=>setYearTo(e.target.value)}/></label>
  </div>;
}

function EmptyState({title="Aguardando dados", text="Importe o arquivo CSV para visualizar análises calculadas a partir da base original."}) {
  return <div className="empty-state"><div><Database size={24}/></div><b>{title}</b><span>{text}</span></div>;
}
function Panel({title, subtitle, action, children, className=""}) {
  return <section className={`panel ${className}`}><div className="panel-head"><div><h3>{title}</h3>{subtitle&&<p>{subtitle}</p>}</div>{action}</div>{children}</section>;
}
function Stat({label,value,detail,icon:Icon,tone="teal"}) {
  return <div className="stat-card"><div className={`stat-icon ${tone}`}><Icon size={19}/></div><div className="stat-label">{label}</div><div className="stat-value">{value}</div><div className="stat-detail">{detail}</div></div>;
}
function Overview(p) {
  const {dataset,series,topCauses,globalCountries,totalDeaths,latest,change,anomalyCount,selectedCountry,selectedCause,countries,causes,setCountry,setCause,yearFrom,yearTo,setYearFrom,setYearTo,minYear,maxYear}=p;
  return <>
    <FilterBar {...{countries,country:selectedCountry,setCountry,causes,cause:selectedCause,setCause,yearFrom,yearTo,setYearFrom,setYearTo,minYear,maxYear}}/>
    <div className="stat-grid">
      <Stat label="Óbitos acumulados · causa selecionada" value={dataset?fmt(totalDeaths):"—"} detail={dataset?`${selectedCause} · ${selectedCountry}`:"Aguardando importação"} icon={Activity}/>
      <Stat label="Último ano disponível" value={latest?latest.year:"—"} detail={latest?`${fmt(latest.deaths)} óbitos registrados`:"Sem série carregada"} icon={Globe2} tone="blue"/>
      <Stat label="Variação no período" value={change===null?"—":`${change>0?"+":""}${fmt(change)}%`} detail="Primeiro ao último ano filtrado" icon={change>=0?ArrowUpRight:ArrowDownRight} tone="amber"/>
      <Stat label="Anos com possível anomalia" value={dataset?anomalyCount:"—"} detail="Critério exploratório: |Z-score| ≥ 2,5" icon={AlertTriangle} tone="purple"/>
    </div>
    <div className="two-col">
      <Panel title="Evolução temporal" subtitle={`${selectedCause} · ${selectedCountry}`} action={<span className="chart-tag">SÉRIE ANUAL</span>}>
        {dataset?<div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={series}><defs><linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#63d6c5" stopOpacity={.28}/><stop offset="100%" stopColor="#63d6c5" stopOpacity={0}/></linearGradient></defs><CartesianGrid strokeDasharray="3 3" stroke="#26364a"/><XAxis dataKey="year" stroke="#8493a7" tickLine={false} axisLine={false}/><YAxis stroke="#8493a7" tickLine={false} axisLine={false} tickFormatter={fmt}/><Tooltip contentStyle={{background:"#17263a",border:"1px solid #304158",borderRadius:10,color:"#fff"}} formatter={v=>fmt(v)}/><Area type="monotone" dataKey="deaths" stroke="#63d6c5" strokeWidth={2.5} fill="url(#areaFill)" name="Óbitos"/></AreaChart></ResponsiveContainer></div>:<EmptyState/>}
      </Panel>
      <Panel title="Principais causas" subtitle={`Acumulado no período · ${selectedCountry}`}>
        {dataset?<div className="rank-list">{topCauses.map((item,i)=><div className="rank-row" key={item.cause}><div className="rank-name"><span>{String(i+1).padStart(2,"0")}</span>{item.cause}</div><div className="rank-track"><i style={{width:`${topCauses[0]?.total?item.total/topCauses[0].total*100:0}%`,background:palette[i%palette.length]}}/></div><b>{fmt(item.total)}</b></div>)}</div>:<EmptyState/>}
      </Panel>
    </div>
    <div className="two-col">
      <Panel title="Países em destaque" subtitle={`Óbitos por ${selectedCause} · período selecionado`}>
        {dataset?<div className="rank-list">{globalCountries.map((item,i)=><div className="rank-row" key={item.country}><div className="rank-name"><span>{i+1}</span>{item.country}</div><div className="rank-track"><i style={{width:`${globalCountries[0]?.total?item.total/globalCountries[0].total*100:0}%`,background:palette[(i+1)%palette.length]}}/></div><b>{fmt(item.total)}</b></div>)}</div>:<EmptyState/>}
      </Panel>
      <Panel title="Como interpretar" subtitle="Leitura responsável dos indicadores">
        <div className="insight-card"><div className="insight-symbol"><Info size={18}/></div><div><b>Volume não é risco individual</b><p>O total de óbitos precisa ser interpretado considerando tamanho e estrutura etária da população, além da qualidade dos registros.</p></div></div>
        <div className="insight-card"><div className="insight-symbol purple"><Sparkles size={18}/></div><div><b>Anomalia não significa causa conhecida</b><p>Uma variação incomum é um sinal para investigação. Eventos históricos e outras fontes ajudam a contextualizar, mas não provam causalidade automaticamente.</p></div></div>
      </Panel>
    </div>
  </>;
}
function Explore(p) {
  const {dataset,countries,selectedCountry,setCountry,causes,selectedCause,setCause,series,topCauses,yearFrom,yearTo,setYearFrom,setYearTo,minYear,maxYear}=p;
  return <>
    <FilterBar {...{countries,country:selectedCountry,setCountry,causes,cause:selectedCause,setCause,yearFrom,yearTo,setYearFrom,setYearTo,minYear,maxYear}}/>
    <Panel title="Série histórica por causa" subtitle="Compare os valores anuais dentro do recorte selecionado.">
      {dataset?<div className="chart-large"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={series}><CartesianGrid strokeDasharray="3 3" stroke="#26364a"/><XAxis dataKey="year" stroke="#8493a7" tickLine={false} axisLine={false}/><YAxis stroke="#8493a7" tickFormatter={fmt} tickLine={false} axisLine={false}/><Tooltip contentStyle={{background:"#17263a",border:"1px solid #304158",borderRadius:10}} formatter={v=>fmt(v)}/><Bar dataKey="deaths" fill="#7399ff" radius={[4,4,0,0]} name="Óbitos"/><Line dataKey="deaths" stroke="#63d6c5" strokeWidth={2} dot={false} name="Tendência"/></ComposedChart></ResponsiveContainer></div>:<EmptyState/>}
    </Panel>
    <Panel title="Distribuição das causas" subtitle={`Acumulado por causa · ${selectedCountry}`}>
      {dataset?<div className="chart-large"><ResponsiveContainer width="100%" height="100%"><BarChart data={topCauses} layout="vertical" margin={{left:24,right:25}}><CartesianGrid strokeDasharray="3 3" stroke="#26364a" horizontal={false}/><XAxis type="number" stroke="#8493a7" tickFormatter={fmt}/><YAxis type="category" dataKey="cause" width={180} stroke="#aab7c8" tickLine={false} axisLine={false}/><Tooltip contentStyle={{background:"#17263a",border:"1px solid #304158",borderRadius:10}} formatter={v=>fmt(v)}/><Bar dataKey="total" radius={[0,5,5,0]}>{topCauses.map((e,i)=><Cell key={e.cause} fill={palette[i%palette.length]}/>)}</Bar></BarChart></ResponsiveContainer></div>:<EmptyState/>}
    </Panel>
  </>;
}
function Anomalies(p) {
  const {dataset,country,setCountry,countries,cause,setCause,causes,anomalies,yearFrom,yearTo,setYearFrom,setYearTo,minYear,maxYear}=p;
  const flagged=anomalies.filter(a=>a.anomaly);
  return <>
    <FilterBar {...{countries,country,setCountry,causes,cause,setCause,yearFrom,yearTo,setYearFrom,setYearTo,minYear,maxYear}}/>
    <div className="method-note"><AlertTriangle size={18}/><div><b>Critério exploratório de sinalização</b><span>O Z-score compara cada ano com os demais anos disponíveis para o mesmo país e causa. Valores com |Z| ≥ 2,5 são sinalizados para investigação — não são prova de erro nem de evento extraordinário.</span></div></div>
    <div className="stat-grid three">
      <Stat label="Anos analisados" value={dataset?anomalies.length:"—"} detail="Dentro do período filtrado" icon={BarChart3}/>
      <Stat label="Sinais detectados" value={dataset?flagged.length:"—"} detail="|Z-score| ≥ 2,5" icon={AlertTriangle} tone="amber"/>
      <Stat label="Maior desvio absoluto" value={dataset&&anomalies.length?fmt(Math.max(...anomalies.map(a=>Math.abs(a.z)))):"—"} detail="Em unidades de desvio-padrão" icon={Activity} tone="purple"/>
    </div>
    <Panel title="Variações sinalizadas" subtitle={`${cause} · ${country}`}>
      {!dataset?<EmptyState/>:flagged.length===0?<EmptyState title="Nenhuma anomalia sinalizada" text="Com os filtros atuais, nenhum ano atingiu o limiar estatístico definido. Isso não significa ausência de eventos relevantes."/>:
      <div className="table-scroll"><table><thead><tr><th>Ano</th><th>Óbitos</th><th>Média dos demais anos</th><th>Z-score</th><th>Variação anual</th><th>Sinal</th></tr></thead><tbody>{flagged.map(a=><tr key={a.year}><td><b>{a.year}</b></td><td>{fmt(a.value)}</td><td>{fmt(a.mean)}</td><td className={a.z>0?"positive":"negative"}>{a.z>0?"+":""}{fmt(a.z)}</td><td>{a.change===null?"—":`${a.change>0?"+":""}${fmt(a.change)}%`}</td><td><span className={`pill ${a.z>0?"up":"down"}`}>{a.z>0?"Acima do padrão":"Abaixo do padrão"}</span></td></tr>)}</tbody></table></div>}
    </Panel>
    <Panel title="Série e referência estatística" subtitle="A linha de referência representa a média dos demais anos da série.">
      {dataset?<div className="chart-large"><ResponsiveContainer width="100%" height="100%"><LineChart data={anomalies}><CartesianGrid strokeDasharray="3 3" stroke="#26364a"/><XAxis dataKey="year" stroke="#8493a7"/><YAxis stroke="#8493a7" tickFormatter={fmt}/><Tooltip contentStyle={{background:"#17263a",border:"1px solid #304158",borderRadius:10}} formatter={v=>fmt(v)}/><Line dataKey="value" stroke="#63d6c5" strokeWidth={2.5} dot={{r:3}} name="Óbitos"/><Line dataKey="mean" stroke="#f4b860" strokeDasharray="5 5" dot={false} name="Média de referência"/></LineChart></ResponsiveContainer></div>:<EmptyState/>}
    </Panel>
  </>;
}
function History({selectedEvent,setSelectedEvent}) {
  return <div className="history-layout">
    <div className="event-list"><div className="section-kicker">LINHA DO TEMPO</div>{historicalEvents.map(ev=><button key={ev.id} onClick={()=>setSelectedEvent(ev)} className={`event-list-item ${selectedEvent.id===ev.id?"active":""}`}><span className="event-year">{ev.year}</span><span><b>{ev.title}</b><small>{ev.country} · {ev.category}</small></span><ArrowUpRight size={16}/></button>)}
      <div className="event-coming"><Sparkles size={18}/><b>Catálogo em expansão</b><span>Novos eventos devem ser adicionados somente após verificação em fontes confiáveis.</span></div>
    </div>
    <article className="event-detail">
      <div className="event-cover"><div className="cover-orbit orbit-one"/><div className="cover-orbit orbit-two"/><div className="cover-content"><span>{selectedEvent.category.toUpperCase()}</span><strong>{selectedEvent.year}</strong><small>{selectedEvent.country}</small></div></div>
      <div className="event-body"><div className="eyebrow">{selectedEvent.date}</div><h2>{selectedEvent.title}</h2><p>{selectedEvent.description}</p>
        <div className="evidence-box"><div><ShieldCheck size={18}/> EVIDÊNCIA DOCUMENTAL</div><p>{selectedEvent.evidence}</p></div>
        <div className="caution-box"><Info size={18}/><p>{selectedEvent.note}</p></div>
        <h3>Fontes consultadas</h3><div className="source-links">{selectedEvent.sources.map(s=><a key={s.url} href={s.url} target="_blank" rel="noreferrer">{s.label}<ArrowUpRight size={14}/></a>)}</div>
        <div className="event-footnote">A associação entre evento e variação estatística deve ser avaliada caso a caso. A coincidência entre ano e país não demonstra, isoladamente, relação causal.</div>
      </div>
    </article>
  </div>;
}
function Methodology() {
  return <div className="method-grid">
    <Panel title="Fontes de dados" subtitle="Bases necessárias para a análise">
      <div className="method-item"><div className="method-number">01</div><div><b>Dataset principal — causas de morte</b><p>Arquivo CSV disponibilizado no Kaggle “Causes of Death Around the World”, com séries anuais por país e causa. O arquivo deve ser importado na aplicação para gerar os indicadores.</p><a href="https://www.kaggle.com/datasets/iamsouravbanerjee/cause-of-deaths-around-the-world" target="_blank" rel="noreferrer">Acessar dataset no Kaggle <ArrowUpRight size={13}/></a></div></div>
      <div className="method-item"><div className="method-number">02</div><div><b>Eventos históricos — fontes oficiais e científicas</b><p>Registros documentais são usados para contextualizar eventos, com país, data, categoria, evidência e links de referência.</p></div></div>
    </Panel>
    <Panel title="Detecção estatística" subtitle="Regras usadas para destacar observações">
      <div className="formula-card"><span>Z-SCORE</span><code>z = (x − μ) / σ</code><p>Compara o valor anual com a distribuição dos demais anos da série do mesmo país e causa. O limiar inicial é |z| ≥ 2,5.</p></div>
      <div className="formula-card"><span>VARIAÇÃO PERCENTUAL</span><code>Δ% = ((xₜ − xₜ₋₁) / |xₜ₋₁|) × 100</code><p>Mostra a mudança em relação ao ano anterior. Deve ser lida junto com o volume absoluto e o contexto.</p></div>
      <div className="formula-card"><span>ASSOCIAÇÃO HISTÓRICA</span><code>País + ano + causa compatível</code><p>É uma etapa de investigação documental, não uma inferência automática de causalidade.</p></div>
    </Panel>
    <Panel title="Limitações e cuidados" subtitle="O que os dados permitem — e o que não permitem concluir." className="wide-panel">
      <ul className="limitations"><li>Dados anuais não permitem identificar em qual mês ou dia ocorreu uma elevação.</li><li>Contagens absolutas não equivalem a taxas de mortalidade nem medem risco individual.</li><li>Diferenças de cobertura, classificação e qualidade dos registros podem afetar comparações entre países.</li><li>“Afogamento” é uma categoria de causa de morte; não identifica automaticamente tsunami, enchente ou outro mecanismo.</li><li>Uma anomalia estatística é um alerta exploratório, não uma conclusão epidemiológica.</li><li>Associações históricas precisam ser sustentadas por fontes externas independentes.</li></ul>
    </Panel>
  </div>;
}

export default App;
