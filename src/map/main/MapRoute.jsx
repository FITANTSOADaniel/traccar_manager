
import { useEffect, useMemo } from 'react';
import { useTheme } from '@mui/material/styles';
import useMapLayer from '../core/useMapLayer';
import { toMapCoordinates } from '../core/mapUtil';
import { map } from '../core/MapView';

const MapRoute = ({ routes = [], selectedIndex = 0 }) => {
  const theme = useTheme();

  const data = useMemo(() => {
    const features = [];

    routes.forEach((route, index) => {
      const coordinates = route.geometry?.coordinates?.map(
        ([longitude, latitude]) =>
          toMapCoordinates(longitude, latitude),
      ) || [];

      if (coordinates.length < 2) return;

      features.push({
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates,
        },
        properties: {
          role: 'route',
          routeIndex: index,
          selected: index === selectedIndex,
        },
      });

      // Les marqueurs correspondent uniquement à la route sélectionnée
      if (index === selectedIndex) {
        features.push({
          type: 'Feature',
          geometry: {
            type: 'Point',
            coordinates: coordinates[0],
          },
          properties: {
            role: 'start',
          },
        });

        features.push({
          type: 'Feature',
          geometry: {
            type: 'Point',
            coordinates: coordinates[coordinates.length - 1],
          },
          properties: {
            role: 'end',
          },
        });
      }
    });

    return {
      type: 'FeatureCollection',
      features,
    };
  }, [routes, selectedIndex]);

  useMapLayer({
    layers: [
      {
        key: 'route',
        type: 'line',
        filter: ['==', ['geometry-type'], 'LineString'],
        layout: {
          'line-join': 'round',
          'line-cap': 'round',
        },
        paint: {
          'line-color': [
            'case',
            ['get', 'selected'],
            '#1976d2',
            '#9e9e9e',
          ],
          'line-width': [
            'case',
            ['get', 'selected'],
            6,
            4,
          ],
          'line-opacity': [
            'case',
            ['get', 'selected'],
            1,
            0.65,
          ],
        },
      },
      {
        key: 'markers',
        type: 'circle',
        filter: ['==', ['geometry-type'], 'Point'],
        paint: {
          'circle-radius': 8,
          'circle-color': [
            'match',
            ['get', 'role'],
            'start', '#16a34a',
            'end', '#dc2626',
            '#1976d2',
          ],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2,
        },
      },
    ],
    layersDeps: [theme],
    data,
    dataDeps: [data, theme],
  });

  // Zoom automatique sur la route sélectionnée
  useEffect(() => {
    const geometry = routes[selectedIndex]?.geometry;

    const coordinates = geometry?.coordinates?.map(
      ([longitude, latitude]) =>
        toMapCoordinates(longitude, latitude),
    ) || [];

    if (coordinates.length < 2) return;

    const longitudes = coordinates.map(([longitude]) => longitude);
    const latitudes = coordinates.map(([, latitude]) => latitude);

    map.fitBounds(
      [
        [Math.min(...longitudes), Math.min(...latitudes)],
        [Math.max(...longitudes), Math.max(...latitudes)],
      ],
      {
        padding: 60,
        maxZoom: 15,
        duration: 1000,
      },
    );
  }, [routes, selectedIndex]);

  return null;
};

export default MapRoute;
