import type { RecordItem, WorldCountry } from '../types';
import { store } from '../core/store';
import { clamp, esc } from '../core/utils';
import { btn } from './helpers';
import { showToast } from './toast';

export interface MapCallbacks {
  onPinEdit: (country: WorldCountry | null, lat: number, lon: number, recordId?: string) => void;
  onRerender: () => void;
}

const mapUI = {
  zoom: 1,
  x: 500,
  y: 250,
  country: '',
};

let countriesCache: WorldCountry[] | null = null;
let loadingPromise: Promise<WorldCountry[]> | null = null;

export function getLoadedCountries(): WorldCountry[] {
  return countriesCache ?? [];
}

export async function ensureCountriesLoaded(): Promise<WorldCountry[]> {
  if (countriesCache) return countriesCache;
  if (!loadingPromise) {
    loadingPromise = import('../data/world-countries.json').then((mod) => {
      countriesCache = mod.default as WorldCountry[];
      return countriesCache;
    });
  }
  return loadingPromise;
}

function mapPoint(lat: number | string, lon: number | string): { x: number; y: number } {
  return {
    x: ((Number(lon) + 180) * 1000) / 360,
    y: ((90 - Number(lat)) * 500) / 180,
  };
}

function mapViewBox(): string {
  const w = 1000 / mapUI.zoom;
  const h = 500 / mapUI.zoom;
  mapUI.x = clamp(mapUI.x, w / 2, 1000 - w / 2);
  mapUI.y = clamp(mapUI.y, h / 2, 500 - h / 2);
  return `${mapUI.x - w / 2} ${mapUI.y - h / 2} ${w} ${h}`;
}

function mappedTrips(): RecordItem[] {
  return store.getRecords('vacation').filter((r) => {
    const lat = r.values.Latitude;
    const lon = r.values.Longitude;
    return (
      lat !== undefined &&
      lon !== undefined &&
      lat !== '' &&
      lon !== '' &&
      Number.isFinite(Number(lat)) &&
      Number.isFinite(Number(lon))
    );
  });
}

export function renderRecoveryMapShell(): string {
  const countries = countriesCache;
  if (!countries) {
    return `<section class="recovery-map panel" id="recoveryMapSection">
      <div class="panel-head">
        <div>
          <div class="panel-kicker">Your travel atlas</div>
          <h2 class="panel-title">A world worth slowing down for.</h2>
        </div>
        <span class="meta">Lazy-loading Natural Earth vector atlas…</span>
      </div>
      <div class="world-frame"><div class="map-loading">Loading 177 countries…</div></div>
    </section>`;
  }

  const trips = mappedTrips();
  const visited = trips.filter((r) => r.values.Status === 'Visited');
  const visitedCountryNames = new Set(visited.map((r) => String(r.values.Country || '')).filter(Boolean));

  const worldPaths = countries
    .map(
      (c) =>
        `<path class="world-country ${visitedCountryNames.has(c.name) ? 'country-visited' : ''}" d="${c.d}" data-country="${c.id}"><title>${esc(c.name)}${
          visitedCountryNames.has(c.name) ? ' · Visited' : ''
        }</title></path>`
    )
    .join('');

  const sortedCountries = [...countries].sort((a, b) => a.name.localeCompare(b.name));

  return `<section class="recovery-map panel" id="recoveryMapSection">
    <div class="panel-head">
      <div>
        <div class="panel-kicker">Your travel atlas</div>
        <h2 class="panel-title">A world worth slowing down for.</h2>
      </div>
      <span class="meta">${visited.length} visited places · ${visitedCountryNames.size} countries</span>
    </div>
    <div class="map-toolbar">
      <label>Find a country
        <select id="mapCountry">
          <option value="">Choose a destination…</option>
          ${sortedCountries
            .map(
              (c) =>
                `<option value="${c.id}" ${mapUI.country === c.id ? 'selected' : ''}>${esc(c.name)}</option>`
            )
            .join('')}
        </select>
      </label>
      ${btn('Mark a visit', 'map-mark', '', true)}
      <div class="map-zoom">
        ${btn('−', 'map-zoom', 'data-factor="0.7" aria-label="Zoom out"')}
        <span id="mapZoomLabel">${mapUI.zoom.toFixed(1)}×</span>
        ${btn('+', 'map-zoom', 'data-factor="1.4" aria-label="Zoom in"')}
        ${btn('Reset', 'map-reset')}
      </div>
    </div>
    <div class="world-frame">
      <svg id="worldMap" viewBox="${mapViewBox()}" role="img" aria-label="Interactive world map. Click any country to pin a trip, or drag to explore.">
        <rect width="1000" height="500" class="map-ocean"/>
        ${[125, 250, 375].map((y) => `<path d="M0 ${y}H1000" class="map-grid"/>`).join('')}
        ${[166, 333, 500, 666, 833].map((x) => `<path d="M${x} 0V500" class="map-grid"/>`).join('')}
        <g>${worldPaths}</g>
        <g class="map-labels">
          <text x="190" y="240">PACIFIC OCEAN</text>
          <text x="400" y="265">ATLANTIC OCEAN</text>
          <text x="735" y="335">INDIAN OCEAN</text>
        </g>
        ${trips
          .map((r) => {
            const p = mapPoint(r.values.Latitude, r.values.Longitude);
            const isVisited = r.values.Status === 'Visited';
            return `<g class="trip-pin ${isVisited ? 'visited' : 'planned'}" transform="translate(${p.x},${p.y})" data-trip="${r.id}" role="button" tabindex="0" aria-label="${esc(r.values.Place)} · ${esc(r.values.Status)}">
              <circle r="8" class="pin-halo"/>
              <circle r="3.4"/>
              <title>${esc(r.values.Place)} · ${esc(r.values.Status)}</title>
            </g>`;
          })
          .join('')}
      </svg>
      <div class="map-hint">Click to mark a place · Drag to explore · Scroll or + / − to zoom</div>
    </div>
    <div class="map-bottom">
      <div class="map-legend">
        <span><i class="legend-visited"></i>Visited</span>
        <span><i class="legend-planned"></i>Planned / wishlist</span>
      </div>
      <a href="https://github.com/topojson/world-atlas" target="_blank" rel="noopener noreferrer">Map: Natural Earth / world-atlas</a>
    </div>
  </section>`;
}

export function handleMapAction(action: string, el: HTMLElement, callbacks: MapCallbacks): boolean {
  const svg = document.getElementById('worldMap');
  const label = document.getElementById('mapZoomLabel');
  if (action === 'map-zoom') {
    const factor = Number(el.dataset.factor || 1);
    mapUI.zoom = clamp(mapUI.zoom * factor, 1, 7);
    svg?.setAttribute('viewBox', mapViewBox());
    if (label) label.textContent = `${mapUI.zoom.toFixed(1)}×`;
    return true;
  }
  if (action === 'map-reset') {
    mapUI.zoom = 1;
    mapUI.x = 500;
    mapUI.y = 250;
    mapUI.country = '';
    callbacks.onRerender();
    return true;
  }
  if (action === 'map-mark') {
    const countries = getLoadedCountries();
    const found = countries.find((c) => c.id === mapUI.country);
    if (!found) {
      document.getElementById('mapCountry')?.focus();
      showToast('Choose a country from the dropdown, or click directly on the map.');
      return true;
    }
    callbacks.onPinEdit(found, found.lat, found.lon);
    return true;
  }
  return false;
}

export function bindRecoveryMap(callbacks: MapCallbacks): void {
  const section = document.getElementById('recoveryMapSection');
  if (!section) return;

  if (!countriesCache) {
    void ensureCountriesLoaded().then(() => {
      if (document.getElementById('recoveryMapSection')) {
        callbacks.onRerender();
      }
    });
    return;
  }

  const select = document.getElementById('mapCountry') as HTMLSelectElement | null;
  const svg = document.getElementById('worldMap') as SVGSVGElement | null;
  if (!svg) return;

  const countries = countriesCache;

  if (select) {
    select.onchange = () => {
      mapUI.country = select.value;
      const found = countries.find((c) => c.id === select.value);
      if (found) {
        const pt = mapPoint(found.lat, found.lon);
        mapUI.x = pt.x;
        mapUI.y = pt.y;
        mapUI.zoom = 2.6;
        svg.setAttribute('viewBox', mapViewBox());
        const lbl = document.getElementById('mapZoomLabel');
        if (lbl) lbl.textContent = `${mapUI.zoom.toFixed(1)}×`;
      }
    };
  }

  svg.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.18 : 0.84;
      mapUI.zoom = clamp(mapUI.zoom * factor, 1, 7);
      svg.setAttribute('viewBox', mapViewBox());
      const lbl = document.getElementById('mapZoomLabel');
      if (lbl) lbl.textContent = `${mapUI.zoom.toFixed(1)}×`;
    },
    { passive: false }
  );

  let down: { x: number; y: number; cx: number; cy: number } | null = null;
  let moved = false;

  svg.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    down = { x: e.clientX, y: e.clientY, cx: mapUI.x, cy: mapUI.y };
    moved = false;
    svg.setPointerCapture(e.pointerId);
  });

  svg.addEventListener('pointermove', (e) => {
    if (!down) return;
    const dx = e.clientX - down.x;
    const dy = e.clientY - down.y;
    if (Math.abs(dx) + Math.abs(dy) > 5) moved = true;
    if (moved) {
      const box = svg.getBoundingClientRect();
      mapUI.x = down.cx - (dx * 1000) / mapUI.zoom / box.width;
      mapUI.y = down.cy - (dy * 500) / mapUI.zoom / box.height;
      svg.setAttribute('viewBox', mapViewBox());
    }
  });

  svg.addEventListener('pointerup', (e) => {
    if (!down) return;
    svg.releasePointerCapture(e.pointerId);
    down = null;
    if (moved) return;

    const target = document.elementFromPoint(e.clientX, e.clientY) as Element | null;
    const pin = target?.closest<SVGGElement>('[data-trip]');
    if (pin?.dataset.trip) {
      callbacks.onPinEdit(null, 0, 0, pin.dataset.trip);
      return;
    }

    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const local = pt.matrixTransform(ctm.inverse());
    const countryId = target?.closest<SVGPathElement>('[data-country]')?.dataset.country;
    const country = countries.find((c) => c.id === countryId) ?? null;
    const lat = 90 - (local.y * 180) / 500;
    const lon = (local.x * 360) / 1000 - 180;
    callbacks.onPinEdit(country, lat, lon);
  });

  svg.addEventListener('pointercancel', () => {
    down = null;
  });

  svg.addEventListener('keydown', (e) => {
    const target = e.target as Element | null;
    const pin = target?.closest<SVGGElement>('[data-trip]');
    if (pin?.dataset.trip && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      callbacks.onPinEdit(null, 0, 0, pin.dataset.trip);
    }
  });
}
