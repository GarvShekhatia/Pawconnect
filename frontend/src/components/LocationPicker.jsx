import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocateFixed } from 'lucide-react';
import { MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet';

const pickerIcon = L.divIcon({
  className: 'pawconnect-picker-pin',
  html: '<div style="width:20px;height:20px;border-radius:9999px;background:#E07A3D;border:3px solid #FFFFFF;box-shadow:0 2px 6px rgba(0,0,0,0.4);"></div>',
  iconSize: [20, 20],
  iconAnchor: [10, 10],
});

function ClickHandler({ onPick }) {
  useMapEvents({
    click(e) {
      onPick(Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5)));
    },
  });
  return null;
}

export function LocationPicker({ latitude, longitude, onChange }) {
  function handleUseMyLocation() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      onChange(
        Number(pos.coords.latitude.toFixed(5)),
        Number(pos.coords.longitude.toFixed(5))
      );
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-stone-600">
          Click on the map to set location (public listings are automatically approximated on the server).
        </p>
        <button
          type="button"
          onClick={handleUseMyLocation}
          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-charcoal hover:bg-warm-cream"
        >
          <LocateFixed className="h-3.5 w-3.5 text-forest-green" />
          Use My Location
        </button>
      </div>

      <div className="h-72 w-full overflow-hidden rounded-xl border border-stone-300">
        <MapContainer center={[latitude, longitude]} zoom={13} className="h-full w-full">
          <TileLayer
            attribution='&copy; OpenStreetMap'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <ClickHandler onPick={onChange} />
          <Marker position={[latitude, longitude]} icon={pickerIcon} />
        </MapContainer>
      </div>

      <p className="font-mono text-xs text-stone-500">
        Selected coordinates: {latitude}, {longitude}
      </p>
    </div>
  );
}
