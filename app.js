'use strict';

const API_BASE        = 'https://api.jolpi.ca/ergast/f1';
const WEATHER_API     = 'https://api.open-meteo.com/v1/forecast';
const CIRCUIT_SVG_BASE = 'https://raw.githubusercontent.com/bacinger/f1-circuits/master/circuits';

const CIRCUIT_INFO = {
  bahrain:       { length: 5.412, svg: 'bh' },
  jeddah:        { length: 6.174, svg: 'sa' },
  albert_park:   { length: 5.278, svg: 'au' },
  suzuka:        { length: 5.807, svg: 'jp' },
  shanghai:      { length: 5.451, svg: 'cn' },
  miami:         { length: 5.412, svg: 'us-miami' },
  imola:         { length: 4.909, svg: 'it-imola' },
  monaco:        { length: 3.337, svg: 'mc' },
  catalunya:     { length: 4.657, svg: 'es' },
  villeneuve:    { length: 4.361, svg: 'ca' },
  red_bull_ring: { length: 4.318, svg: 'at' },
  silverstone:   { length: 5.891, svg: 'gb' },
  hungaroring:   { length: 4.381, svg: 'hu' },
  spa:           { length: 7.004, svg: 'be' },
  zandvoort:     { length: 4.259, svg: 'nl' },
  monza:         { length: 5.793, svg: 'it-monza' },
  baku:          { length: 6.003, svg: 'az' },
  marina_bay:    { length: 4.940, svg: 'sg' },
  americas:      { length: 5.513, svg: 'us-austin' },
  rodriguez:     { length: 4.304, svg: 'mx' },
  interlagos:    { length: 4.309, svg: 'br' },
  vegas:         { length: 6.201, svg: 'us-vegas' },
  losail:        { length: 5.380, svg: 'qa' },
  yas_marina:    { length: 5.281, svg: 'ae' },
};

const TEAM_COLORS = {
  mercedes:     '#00D2BE',
  ferrari:      '#DC0000',
  mclaren:      '#FF8000',
  red_bull:     '#3671C6',
  alpine:       '#FF87BC',
  haas:         '#B6BABD',
  williams:     '#64C4FF',
  aston_martin: '#358C75',
  rb:           '#6692FF',
  sauber:       '#52E252',
  kick_sauber:  '#52E252',
  cadillac:     '#E8002D',
};

const NATIONALITY_FLAGS = {
  'American':      '🇺🇸',
  'Australian':    '🇦🇺',
  'Austrian':      '🇦🇹',
  'Belgian':       '🇧🇪',
  'Brazilian':     '🇧🇷',
  'British':       '🇬🇧',
  'Canadian':      '🇨🇦',
  'Chinese':       '🇨🇳',
  'Danish':        '🇩🇰',
  'Dutch':         '🇳🇱',
  'Finnish':       '🇫🇮',
  'French':        '🇫🇷',
  'German':        '🇩🇪',
  'Italian':       '🇮🇹',
  'Japanese':      '🇯🇵',
  'Mexican':       '🇲🇽',
  'Monegasque':    '🇲🇨',
  'New Zealander': '🇳🇿',
  'Russian':       '🇷🇺',
  'Spanish':       '🇪🇸',
  'Swedish':       '🇸🇪',
  'Swiss':         '🇨🇭',
  'Thai':          '🇹🇭',
};

const COUNTRY_FLAGS = {
  'Australia':            '🇦🇺',
  'Austria':              '🇦🇹',
  'Azerbaijan':           '🇦🇿',
  'Bahrain':              '🇧🇭',
  'Belgium':              '🇧🇪',
  'Brazil':               '🇧🇷',
  'Canada':               '🇨🇦',
  'China':                '🇨🇳',
  'Hungary':              '🇭🇺',
  'Italy':                '🇮🇹',
  'Japan':                '🇯🇵',
  'Mexico':               '🇲🇽',
  'Monaco':               '🇲🇨',
  'Netherlands':          '🇳🇱',
  'Qatar':                '🇶🇦',
  'Saudi Arabia':         '🇸🇦',
  'Singapore':            '🇸🇬',
  'Spain':                '🇪🇸',
  'United Arab Emirates': '🇦🇪',
  'United Kingdom':       '🇬🇧',
  'United States':        '🇺🇸',
  'USA':                  '🇺🇸',
  'UK':                   '🇬🇧',
};

// ── App state ──────────────────────────────────────────────────
const state = {
  session:     'race',
  page:        1,
  timer:       null,
  raceData:    null,
  sprintData:  null,
  pitStops:    {},
};

// ── API helpers ────────────────────────────────────────────────
async function fetchJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}: ${url}`);
  return res.json();
}

async function loadRaceData() {
  const data = await fetchJSON(`${API_BASE}/current/last/results.json`);
  return data.MRData.RaceTable.Races[0];
}

async function loadSprintData(season, round) {
  try {
    const data = await fetchJSON(`${API_BASE}/${season}/${round}/sprint.json`);
    return data.MRData.RaceTable.Races[0] || null;
  } catch {
    return null;
  }
}

async function loadPitStops(season, round) {
  try {
    const data = await fetchJSON(`${API_BASE}/${season}/${round}/pitstops.json?limit=200`);
    const stops = data.MRData.RaceTable.Races[0]?.PitStops || [];
    return stops.reduce((acc, s) => {
      acc[s.driverId] = (acc[s.driverId] || 0) + 1;
      return acc;
    }, {});
  } catch {
    return {};
  }
}

async function loadWeather(lat, lng) {
  try {
    const url = `${WEATHER_API}?latitude=${lat}&longitude=${lng}` +
      `&current=temperature_2m,relative_humidity_2m,surface_temperature&timezone=auto`;
    const data = await fetchJSON(url);
    return {
      airTemp:   data.current.temperature_2m,
      humidity:  data.current.relative_humidity_2m,
      trackTemp: data.current.surface_temperature,
    };
  } catch {
    return null;
  }
}

// ── Render helpers ─────────────────────────────────────────────
function getFlag(nationality) { return NATIONALITY_FLAGS[nationality] || '🏁'; }
function getCountryFlag(country) { return COUNTRY_FLAGS[country] || ''; }
function getTeamColor(id) { return TEAM_COLORS[id] || '#888'; }

function medalHtml(pos) {
  if (pos === 1) return `<span class="medal medal-gold">1</span>`;
  if (pos === 2) return `<span class="medal medal-silver">2</span>`;
  if (pos === 3) return `<span class="medal medal-bronze">3</span>`;
  return `<span>${pos}</span>`;
}

function driverHtml(d) {
  return `<span class="first-initial">${d.givenName[0]}.</span>&nbsp;` +
         `<span class="last-name">${d.familyName.toUpperCase()}</span>`;
}

function buildRow(r, pitsMap) {
  const pos      = parseInt(r.position);
  const posClass = pos <= 3 ? ` pos-${pos}` : '';
  const time     = r.Time?.time || r.status || '—';
  const pits     = pitsMap[r.Driver.driverId] ?? 0;
  const pts      = parseFloat(r.points) || '';
  const color    = getTeamColor(r.Constructor.constructorId);

  return `<div class="result-row${posClass}">
    <div class="col-pos">${medalHtml(pos)}</div>
    <div class="col-driver">
      <span class="driver-flag">${getFlag(r.Driver.nationality)}</span>
      <span class="driver-name">${driverHtml(r.Driver)}</span>
    </div>
    <div class="col-team"><div class="team-bar" style="background:${color}"></div></div>
    <div class="col-time">${time}</div>
    <div class="col-laps">${r.laps}</div>
    <div class="col-pits">${pits}</div>
    <div class="col-points">${pts}</div>
  </div>`;
}

// ── Page switching ─────────────────────────────────────────────
function showPage(n) {
  state.page = n;

  document.getElementById('page-1').classList.toggle('active', n === 1);
  document.getElementById('page-2').classList.toggle('active', n === 2);
  document.getElementById('dot-1').classList.toggle('active', n === 1);
  document.getElementById('dot-2').classList.toggle('active', n === 2);
}

function startRotation() {
  if (state.timer) clearInterval(state.timer);
  state.timer = setInterval(() => showPage(state.page === 1 ? 2 : 1), 8000);
}

// ── Render results ─────────────────────────────────────────────
function renderResults(session) {
  const data    = session === 'sprint' ? state.sprintData : state.raceData;
  if (!data) return;

  const results = data.Results || data.SprintResults || [];
  const pits    = session === 'race' ? state.pitStops : {};

  document.getElementById('page-1').innerHTML =
    results.slice(0, 11).map(r => buildRow(r, pits)).join('');

  const rest = results.slice(11);
  document.getElementById('page-2').innerHTML = rest.length
    ? rest.map(r => buildRow(r, pits)).join('')
    : '<p style="padding:24px;color:#555;text-align:center;font-size:13px">No further classified results</p>';

  document.getElementById('results-title').textContent =
    session === 'sprint' ? 'SPRINT RESULT' : 'RACE RESULT';
}

// ── Render circuit ─────────────────────────────────────────────
function renderCircuit(race, weather) {
  const circuit = race.Circuit;
  const info    = CIRCUIT_INFO[circuit.circuitId] || {};
  const laps    = parseInt(race.Results?.[0]?.laps || 0);

  document.getElementById('circuit-name').textContent =
    circuit.circuitName.toUpperCase();

  // Track SVG
  if (info.svg) {
    const img = document.getElementById('track-map-img');
    img.src = `${CIRCUIT_SVG_BASE}/${info.svg}.svg`;
    img.onerror = () => {
      img.style.display = 'none';
      document.getElementById('track-fallback').style.display = 'flex';
    };
  }

  // Stats
  document.getElementById('num-laps').textContent = laps || '—';
  if (info.length) {
    document.getElementById('circuit-length').textContent = info.length.toFixed(3);
    if (laps) {
      document.getElementById('race-distance').textContent =
        (info.length * laps).toFixed(1);
    }
  }

  // Weather
  if (weather) {
    document.getElementById('weather-air-temp').textContent   = `${weather.airTemp.toFixed(1)}°C`;
    document.getElementById('weather-humidity').textContent   = `${weather.humidity.toFixed(1)}%`;
    document.getElementById('weather-track-temp').textContent = `${weather.trackTemp.toFixed(1)}°C`;
  }
}

// ── Render header ──────────────────────────────────────────────
function renderHeader(race) {
  document.getElementById('race-country-flag').textContent =
    getCountryFlag(race.Circuit.Location.country);
  document.getElementById('race-title-text').textContent =
    `${race.raceName.toUpperCase()} – ROUND ${race.round}`;
}

// ── Interaction ────────────────────────────────────────────────
function setupInteraction() {
  document.querySelectorAll('.session-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.dataset.session === state.session) return;
      state.session = btn.dataset.session;
      document.querySelectorAll('.session-tab')
        .forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      renderResults(state.session);
      showPage(1);
      startRotation();
    });
  });

  document.getElementById('dot-1').addEventListener('click', () => {
    clearInterval(state.timer);
    showPage(1);
    startRotation();
  });

  document.getElementById('dot-2').addEventListener('click', () => {
    clearInterval(state.timer);
    showPage(2);
    startRotation();
  });
}

// ── Init ───────────────────────────────────────────────────────
async function init() {
  try {
    const race = await loadRaceData();
    const { lat, long } = race.Circuit.Location;
    const { season, round } = race;

    const [sprint, pitStops, weather] = await Promise.all([
      loadSprintData(season, round),
      loadPitStops(season, round),
      loadWeather(lat, long),
    ]);

    state.raceData   = race;
    state.sprintData = sprint;
    state.pitStops   = pitStops;

    if (sprint) {
      document.getElementById('sprint-tab').style.display = '';
    }

    renderHeader(race);
    renderCircuit(race, weather);
    renderResults('race');
    showPage(1);
    setupInteraction();
    startRotation();

    document.getElementById('loading-screen').classList.add('hidden');
    document.getElementById('dashboard').classList.remove('hidden');

  } catch (err) {
    console.error(err);
    document.getElementById('loading-screen').innerHTML = `
      <p style="color:var(--f1-red);font-size:16px;margin-bottom:12px">
        Failed to load F1 data
      </p>
      <button onclick="location.reload()"
        style="padding:8px 20px;background:var(--f1-red);color:white;
               border:none;cursor:pointer;font-size:14px;border-radius:4px">
        Retry
      </button>`;
  }
}

init();
