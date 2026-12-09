import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet';
import { Link } from 'react-router-dom';
import { formatAgeMonths, JAIPUR_CENTER, LISTING_TYPE_META, SPECIES_LABELS } from '../utils/formatters.js';

const defaultMarkerIcon = L.divIcon({
  className: 'pawconnect-map-pin',
  html: '<div style="width:18px;height:18px;border-radius:9999px;background:#1F5E3B;border:3px solid #FFFFFF;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></div>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

export function MapView({ animals, center = JAIPUR_CENTER, zoom = 12 }) {
  const mapCenter = [center.latitude, center.longitude];

  return (
    <div className="h-[480px] w-full overflow-hidden rounded-2xl border border-stone-200 bg-warm-cream shadow-sm">
      <MapContainer center={mapCenter} zoom={zoom} className="h-full w-full" scrollWheelZoom>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {animals.map((animal) => {
          if (!animal.location?.latitude || !animal.location?.longitude) return null;
          const meta = LISTING_TYPE_META[animal.listingType];
          return (
            <Marker
              key={animal.id}
              position={[animal.location.latitude, animal.location.longitude]}
              icon={defaultMarkerIcon}
            >
              <Popup>
                <div className="min-w-44 space-y-1 text-charcoal">
                  <p className="text-xs font-semibold text-forest-green">
                    {meta?.label || animal.listingType} · {SPECIES_LABELS[animal.species]}
                  </p>
                  <p className="text-sm font-bold">
                    {animal.name || `Unnamed ${SPECIES_LABELS[animal.species]}`}
                  </p>
                  <p className="text-xs text-stone-600">
                    {formatAgeMonths(animal.ageMonths)} · {animal.location.areaLabel}
                  </p>
                  <Link
                    to={`/animals/${animal.id}`}
                    className="mt-1 inline-block text-xs font-semibold text-forest-green underline"
                  >
                    View Profile
                  </Link>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
}
