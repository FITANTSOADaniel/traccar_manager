
import { useEffect, useState } from 'react';
import {
  Autocomplete,
  Box,
  Button,
  CircularProgress,
  Popover,
  Stack,
  TextField,
  Typography,
  useTheme,
} from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import { createRoot } from 'react-dom/client';
import AltRouteIcon from '@mui/icons-material/AltRoute';
import { map } from '../core/MapView';

const API_URL = 'http://localhost:8080/api/routes/calculate';
const GEOCODING_URL = 'http://localhost:8080/api/geocoding/cities';

const useStyles = makeStyles()((theme) => ({
  button: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: '#333',
  },
  panel: {
    width: theme.spacing(40),
    padding: theme.spacing(2),
  },
}));

const RoutePlanner = ({
  onRouteCalculated,
  onRouteSelected,
  onRouteCleared,
}) => {
  const theme = useTheme();
  const { classes, cx } = useStyles();

  const [anchorEl, setAnchorEl] = useState(null);
  const [departure, setDeparture] = useState(null);
  const [destination, setDestination] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [routes, setRoutes] = useState([]);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const [departureOptions, setDepartureOptions] = useState([]);
  const [destinationOptions, setDestinationOptions] = useState([]);

  const [departureLoading, setDepartureLoading] = useState(false);
  const [destinationLoading, setDestinationLoading] = useState(false);

  const formatDuration = (seconds) => {
    const totalMinutes = Math.round(seconds / 60);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    if (hours > 0) {
      return `${hours} h ${minutes} min`;
    }

    return `${minutes} min`;
  };

  const searchCities = async (query) => {
    if (!query || query.trim().length < 2) {
      return [];
    }

    const response = await fetch(
      `${GEOCODING_URL}?q=${encodeURIComponent(query.trim())}`,
    );

    if (!response.ok) {
      throw new Error('Impossible de rechercher les localités.');
    }

    return response.json();
  };

  const searchDeparture = async (query) => {
    setDepartureLoading(true);

    try {
      setDepartureOptions(await searchCities(query));
    } catch (e) {
      setError(e.message);
    } finally {
      setDepartureLoading(false);
    }
  };

  const searchDestination = async (query) => {
    setDestinationLoading(true);

    try {
      setDestinationOptions(await searchCities(query));
    } catch (e) {
      setError(e.message);
    } finally {
      setDestinationLoading(false);
    }
  };

  // Bouton de calcul dans les contrôles MapLibre
  useEffect(() => {
    let element;
    let iconRoot;

    const control = {
      onAdd: () => {
        element = document.createElement('div');
        element.className = 'maplibregl-ctrl maplibregl-ctrl-group';

        const button = document.createElement('button');
        button.type = 'button';
        button.className = cx('maplibregl-ctrl-icon', classes.button);
        button.title = 'Calculer un itinéraire';
        button.onclick = () => setAnchorEl(button);

        element.appendChild(button);

        iconRoot = createRoot(button);
        iconRoot.render(<AltRouteIcon fontSize="small" />);

        return element;
      },

      onRemove: () => {
        queueMicrotask(() => iconRoot?.unmount());
        element?.remove();
      },
    };

    map.addControl(
      control,
      theme.direction === 'rtl' ? 'top-left' : 'top-right',
    );

    return () => map.removeControl(control);
  }, [theme.direction, classes.button, cx]);

  // Calculer les itinéraires avec Quarkus + OSRM
  const calculateRoute = async (event) => {
    event.preventDefault();

    if (!departure || !destination) {
      setError('Sélectionne une ville de départ et une destination.');
      return;
    }

    setLoading(true);
    setError('');
    setRoutes([]);

    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          startLat: departure.latitude,
          startLon: departure.longitude,
          endLat: destination.latitude,
          endLon: destination.longitude,
        }),
      });

      if (!response.ok) {
        const message = await response.text();
        throw new Error(
          message || 'Erreur lors du calcul de l’itinéraire.',
        );
      }

      const data = await response.json();

      // Vérifier le tableau des itinéraires
      if (!Array.isArray(data.routes) || data.routes.length === 0) {
        throw new Error('Aucun itinéraire retourné par le serveur.');
      }

      // Garder uniquement les itinéraires avec une géométrie exploitable
      const validRoutes = data.routes.filter(
        (route) => route.geometry?.coordinates?.length > 1,
      );

      if (validRoutes.length === 0) {
        throw new Error('Aucune géométrie valide retournée.');
      }

      setRoutes(validRoutes);
      setSelectedIndex(0);

      onRouteCalculated(validRoutes, 0);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  // Sélectionner une alternative
  const selectRoute = (index) => {
    setSelectedIndex(index);
    onRouteSelected(index);
  };

  // Effacer les itinéraires
  const resetRoute = () => {
    setDeparture(null);
    setDestination(null);

    setDepartureOptions([]);
    setDestinationOptions([]);

    setRoutes([]);
    setSelectedIndex(0);
    setError('');

    onRouteCleared();
    setAnchorEl(null);
  };

  const selectedRoute = routes[selectedIndex];

  return (
    <Popover
      anchorEl={anchorEl}
      open={Boolean(anchorEl)}
      onClose={() => setAnchorEl(null)}
      anchorOrigin={{
        vertical: 'bottom',
        horizontal: 'right',
      }}
      transformOrigin={{
        vertical: 'top',
        horizontal: 'right',
      }}
    >
      <Box className={classes.panel}>
        <Typography variant="h6" gutterBottom>
          Calculer un itinéraire
        </Typography>

        <Stack
          component="form"
          spacing={2}
          onSubmit={calculateRoute}
        >
          <Autocomplete
            options={departureOptions}
            value={departure}
            loading={departureLoading}
            getOptionLabel={(option) => option.displayName || ''}
            isOptionEqualToValue={(option, value) =>
              option.latitude === value.latitude &&
              option.longitude === value.longitude
            }
            filterOptions={(options) => options}
            onInputChange={(event, value, reason) => {
              if (reason === 'input') {
                setError('');
                setDeparture(null);
                searchDeparture(value);
              }
            }}
            onChange={(event, value) => setDeparture(value)}
            disabled={loading}
            renderInput={(params) => (
              <TextField
                {...params}
                label="Ville de départ"
                size="small"
                placeholder="Ex : Ivato"
                InputProps={{
                  ...params.InputProps,
                  endAdornment: (
                    <>
                      {departureLoading && (
                        <CircularProgress size={18} />
                      )}
                      {params.InputProps?.endAdornment}
                    </>
                  ),
                }}
              />
            )}
          />

          <Autocomplete
            options={destinationOptions}
            value={destination}
            loading={destinationLoading}
            getOptionLabel={(option) => option.displayName || ''}
            isOptionEqualToValue={(option, value) =>
              option.latitude === value.latitude &&
              option.longitude === value.longitude
            }
            filterOptions={(options) => options}
            onInputChange={(event, value, reason) => {
              if (reason === 'input') {
                setError('');
                setDestination(null);
                searchDestination(value);
              }
            }}
            onChange={(event, value) => setDestination(value)}
            disabled={loading}
            renderInput={(params) => (
              <TextField
                {...params}
                label="Ville de destination"
                size="small"
                placeholder="Ex : Antsirabe"
                InputProps={{
                  ...params.InputProps,
                  endAdornment: (
                    <>
                      {destinationLoading && (
                        <CircularProgress size={18} />
                      )}
                      {params.InputProps?.endAdornment}
                    </>
                  ),
                }}
              />
            )}
          />

          {error && (
            <Typography color="error" variant="body2">
              {error}
            </Typography>
          )}

          <Stack direction="row" spacing={1}>
            <Button
              type="submit"
              variant="contained"
              disabled={loading}
              fullWidth
            >
              {loading ? (
                <CircularProgress size={22} color="inherit" />
              ) : (
                'Calculer'
              )}
            </Button>

            <Button
              type="button"
              variant="outlined"
              color="secondary"
              onClick={resetRoute}
              disabled={loading}
            >
              Effacer
            </Button>
          </Stack>

          {routes.length > 0 && (
            <Box>
              <Typography variant="subtitle2" gutterBottom>
                Itinéraires disponibles ({routes.length})
              </Typography>

              <Stack spacing={1}>
                {routes.map((route, index) => (
                  <Button
                    key={`${route.index}-${index}`}
                    variant={
                      selectedIndex === index
                        ? 'contained'
                        : 'outlined'
                    }
                    color="primary"
                    onClick={() => selectRoute(index)}
                    sx={{
                      justifyContent: 'space-between',
                      textTransform: 'none',
                    }}
                  >
                    <span>Itinéraire {index + 1}</span>
                    <span>
                      {(route.distanceMeters / 1000).toFixed(2)} km
                      {' · '}
                      {formatDuration(route.durationSeconds)}
                    </span>
                  </Button>
                ))}
              </Stack>
            </Box>
          )}

          {selectedRoute && (
            <Box
              sx={{
                mt: 1,
                p: 2,
                borderRadius: 2,
                bgcolor: 'action.hover',
              }}
            >
              <Typography variant="subtitle2" gutterBottom>
                Itinéraire sélectionné
              </Typography>

              <Stack direction="row" spacing={2}>
                <Box flex={1}>
                  <Typography variant="caption" color="text.secondary">
                    Distance
                  </Typography>
                  <Typography variant="h6">
                    {(selectedRoute.distanceMeters / 1000).toFixed(2)} km
                  </Typography>
                </Box>

                <Box flex={1}>
                  <Typography variant="caption" color="text.secondary">
                    Temps estimé
                  </Typography>
                  <Typography variant="h6">
                    {formatDuration(selectedRoute.durationSeconds)}
                  </Typography>
                </Box>
              </Stack>
            </Box>
          )}
        </Stack>
      </Box>
    </Popover>
  );
};

export default RoutePlanner;
