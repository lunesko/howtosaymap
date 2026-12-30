/* global L */

export function createWorldMap(containerEl, onSelect) {
  const map = L.map(containerEl, {
    center: [36, 12],
    zoom: 1,
    minZoom: 1,
    maxZoom: 12,
    worldCopyJump: true,
    zoomControl: true,
  });

  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    attribution: '&copy; OpenStreetMap &copy; CARTO',
    subdomains: 'abcd',
    maxZoom: 19,
  }).addTo(map);

  const markersLayer = L.layerGroup().addTo(map);

  function render(recordings, selectedId) {
    markersLayer.clearLayers();

    recordings.forEach((rec) => {
      const isSelected = rec.id === selectedId;
      const icon = L.divIcon({
        className: `hts-pin ${isSelected ? 'active' : ''}`,
        html: '<div class="hts-pin-dot"></div>',
        iconSize: isSelected ? [18, 18] : [14, 14],
        iconAnchor: isSelected ? [9, 9] : [7, 7],
      });

      const marker = L.marker([rec.lat, rec.lng], {
        icon,
        zIndexOffset: isSelected ? 500 : 0,
      });

      const tooltip = document.createElement('span');
      tooltip.textContent = rec.city + ' · ' + rec.phraseText;
      marker.bindTooltip(tooltip, {
        direction: 'top',
        offset: [0, -10],
        className: 'hts-tooltip',
      });

      marker.on('click', () => onSelect(rec));
      marker.addTo(markersLayer);
    });
  }

  function focusRecording(rec) {
    if (!rec) return;
    map.panTo([rec.lat, rec.lng], { animate: true, duration: 0.45 });
    if (map.getZoom() < 3) {
      map.setZoom(3, { animate: true });
    }
  }

  return { render, focusRecording };
}

export function createPickerMap(containerEl, initialLat, initialLng, onPick) {
  const map = L.map(containerEl, {
    center: [initialLat, initialLng],
    zoom: 4,
    minZoom: 2,
    maxZoom: 12,
  });

  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    attribution: '&copy; CARTO',
    subdomains: 'abcd',
    maxZoom: 19,
  }).addTo(map);

  const pinIcon = L.divIcon({
    className: 'hts-pin active',
    html: '<div class="hts-pin-dot"></div>',
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });

  const marker = L.marker([initialLat, initialLng], { icon: pinIcon }).addTo(map);

  map.on('click', (e) => {
    const lat = Number(e.latlng.lat.toFixed(4));
    const lng = Number(e.latlng.lng.toFixed(4));
    marker.setLatLng([lat, lng]);
    onPick(lat, lng);
  });

  function setPosition(lat, lng) {
    marker.setLatLng([lat, lng]);
    map.panTo([lat, lng]);
  }

  function destroy() {
    map.remove();
  }

  return { setPosition, destroy };
}
