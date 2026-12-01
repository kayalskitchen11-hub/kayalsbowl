'use client';

import { useState } from 'react';

export default function DeliveryLocation({ location, setLocation }) {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  function locate() {
    if (!navigator.geolocation) {
      setMessage('Location access is unavailable. You can continue with your delivery address.');
      return;
    }
    setLoading(true);
    setMessage('Finding your location…');
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setLocation({ latitude: Number(coords.latitude.toFixed(6)), longitude: Number(coords.longitude.toFixed(6)) });
      setLoading(false);
      setMessage('Pin added. Make sure it matches your delivery address.');
    }, error => {
      setLoading(false);
      setMessage(error.code === 1
        ? 'Location permission was denied. You can continue with your delivery address.'
        : 'We couldn’t find your location. Try again or continue with your delivery address.');
    }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });
  }

  let mapUrl;
  if (location) {
    const { latitude, longitude } = location;
    const bounds = [longitude - .004, latitude - .002, longitude + .004, latitude + .002];
    mapUrl = `https://www.openstreetmap.org/export/embed.html?${new URLSearchParams({
      bbox: bounds.join(','), layer: 'mapnik', marker: `${latitude},${longitude}`,
    })}`;
  }

  return (
    <div className="checkout-location">
      <div className="checkout-location-actions">
        <button className="button button-outline" type="button" onClick={locate} disabled={loading}>
          {location ? 'Update location' : 'Use my current location'}
        </button>
        {location && <button className="text-link" type="button" onClick={() => {
          setLocation(null);
          setMessage('Pin removed. We’ll use your delivery address.');
        }} disabled={loading}>Remove pin</button>}
      </div>
      <p>Adding a map pin is optional. OpenStreetMap displays the pin you share.</p>
      <div className="location-status" role="status">{message}</div>
      {mapUrl && <iframe className="checkout-location-map" title="Map of your delivery pin" src={mapUrl} loading="lazy" referrerPolicy="no-referrer" />}
    </div>
  );
}
