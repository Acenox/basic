const $ = (id) => document.getElementById(id);

const WEATHER_CODES = {
  0: ['Clear sky', '☀️'], 1: ['Mainly clear', '🌤️'], 2: ['Partly cloudy', '⛅'],
  3: ['Overcast', '☁️'], 45: ['Fog', '🌫️'], 48: ['Fog', '🌫️'],
  51: ['Light drizzle', '🌦️'], 53: ['Drizzle', '🌦️'], 55: ['Dense drizzle', '🌧️'],
  56: ['Freezing drizzle', '🌧️'], 57: ['Freezing drizzle', '🌧️'],
  61: ['Slight rain', '🌦️'], 63: ['Moderate rain', '🌧️'], 65: ['Heavy rain', '🌧️'],
  66: ['Freezing rain', '🌧️'], 67: ['Heavy freezing rain', '🌧️'],
  71: ['Slight snow', '🌨️'], 73: ['Moderate snow', '🌨️'], 75: ['Heavy snow', '❄️'],
  77: ['Snow grains', '🌨️'], 80: ['Rain showers', '🌦️'], 81: ['Rain showers', '🌧️'],
  82: ['Heavy showers', '⛈️'], 85: ['Snow showers', '🌨️'], 86: ['Heavy snow showers', '❄️'],
  95: ['Thunderstorm', '⛈️'], 96: ['Thunderstorm with hail', '⛈️'],
  99: ['Thunderstorm with hail', '⛈️']
};

const weatherInfo = (code) => WEATHER_CODES[code] || ['Unknown conditions', '🌡️'];
const formatTime = (value) => new Date(value).toLocaleTimeString([], {
  hour: 'numeric',
  minute: '2-digit'
});

function setStatus(message, isError = false) {
  $('status').textContent = message;
  $('status').classList.toggle('error', isError);
}

async function searchCity(name) {
  if (!name.trim()) return;
  setStatus(`Searching for ${name}…`);

  try {
    const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
    url.search = new URLSearchParams({
      name,
      count: '1',
      language: 'en',
      format: 'json'
    });

    const response = await fetch(url);
    if (!response.ok) throw new Error('Location search failed.');

    const data = await response.json();
    if (!data.results?.length) throw new Error('No matching city found. Try another spelling.');

    const city = data.results[0];
    const label = [city.name, city.admin1, city.country].filter(Boolean).join(', ');
    await loadWeather(city.latitude, city.longitude, label);
  } catch (error) {
    setStatus(error.message || 'Something went wrong.', true);
  }
}

async function loadWeather(latitude, longitude, label) {
  $('app').classList.add('loading');
  setStatus('Fetching the latest forecast…');

  try {
    const params = new URLSearchParams({
      latitude,
      longitude,
      timezone: 'auto',
      forecast_days: '7',
      current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m',
      hourly: 'temperature_2m,precipitation_probability,weather_code',
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max'
    });

    const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
    if (!response.ok) throw new Error('Weather service is unavailable. Please try again.');

    const data = await response.json();
    renderWeather(data, label);
    setStatus(`Showing live forecast for ${label}.`);
    $('updated').textContent = `Updated ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
  } catch (error) {
    setStatus(error.message || 'Could not load weather.', true);
  } finally {
    $('app').classList.remove('loading');
  }
}

function renderWeather(data, label) {
  const { current, daily, hourly } = data;
  const condition = weatherInfo(current.weather_code);

  $('place').textContent = label;
  $('date').textContent = new Date().toLocaleDateString([], {
    weekday: 'long', month: 'long', day: 'numeric'
  });
  $('temperature').textContent = `${Math.round(current.temperature_2m)}°`;
  $('condition').textContent = condition[0];
  $('weatherIcon').textContent = condition[1];
  $('feels').textContent = `${Math.round(current.apparent_temperature)}°`;
  $('humidity').textContent = `${current.relative_humidity_2m}%`;
  $('wind').textContent = `${Math.round(current.wind_speed_10m)} km/h`;
  $('sunrise').textContent = formatTime(daily.sunrise[0]);
  $('sunset').textContent = formatTime(daily.sunset[0]);

  $('summary').textContent =
    `It currently feels like ${Math.round(current.apparent_temperature)}°C, ` +
    `with ${current.relative_humidity_2m}% humidity and winds around ` +
    `${Math.round(current.wind_speed_10m)} km/h. ` +
    `${daily.precipitation_probability_max[0] ?? 0}% chance of precipitation today.`;

  let start = hourly.time.findIndex((time) => new Date(time) >= new Date());
  if (start < 0) start = 0;

  $('hourly').innerHTML = Array.from({ length: 8 }, (_, index) => {
    const item = start + index;
    if (item >= hourly.time.length) return '';
    const info = weatherInfo(hourly.weather_code[item]);
    return `<div class="hour">
      <div class="hourtime">${index === 0 ? 'Now' : formatTime(hourly.time[item])}</div>
      <div class="houricon">${info[1]}</div>
      <div class="hourtemp">${Math.round(hourly.temperature_2m[item])}°</div>
      <div class="rain">${hourly.precipitation_probability[item] ?? 0}% rain</div>
    </div>`;
  }).join('');

  $('days').innerHTML = daily.time.map((date, index) => {
    const info = weatherInfo(daily.weather_code[index]);
    const day = index === 0
      ? 'Today'
      : new Date(`${date}T12:00:00`).toLocaleDateString([], { weekday: 'short' });

    return `<div class="day">
      <div class="dayname">${day}</div>
      <div class="dayicon">${info[1]}</div>
      <div class="daytemps">${Math.round(daily.temperature_2m_max[index])}° <span>${Math.round(daily.temperature_2m_min[index])}°</span></div>
    </div>`;
  }).join('');
}

$('searchForm').addEventListener('submit', (event) => {
  event.preventDefault();
  searchCity($('cityInput').value);
});

$('locBtn').addEventListener('click', () => {
  if (!navigator.geolocation) {
    setStatus('Geolocation is not supported by this browser.', true);
    return;
  }

  setStatus('Requesting your location…');
  navigator.geolocation.getCurrentPosition(
    (position) => loadWeather(position.coords.latitude, position.coords.longitude, 'Your location'),
    (error) => setStatus(
      error.code === 1
        ? 'Location permission denied. Search for a city instead.'
        : 'Could not determine location. Search for a city instead.',
      true
    ),
    { enableHighAccuracy: false, timeout: 10000 }
  );
});

// Start with Mumbai as the default city.
loadWeather(19.076, 72.8777, 'Mumbai, Maharashtra, India');
