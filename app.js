// ===== GLOBAL VARIABLES =====
let map;
let marker;
let watchId = null;
let isTracking = false;
let locationHistory = [];
let pathPolyline = null;

// ===== DOM ELEMENTS =====
const startBtn = document.getElementById('startBtn');
const stopBtn = document.getElementById('stopBtn');
const clearBtn = document.getElementById('clearBtn');
const statusBar = document.getElementById('statusBar');
const statusText = document.getElementById('statusText');
const mapOverlay = document.getElementById('mapOverlay');
const historyList = document.getElementById('historyList');

// Location info elements
const latitudeEl = document.getElementById('latitude');
const longitudeEl = document.getElementById('longitude');
const accuracyEl = document.getElementById('accuracy');
const speedEl = document.getElementById('speed');
const altitudeEl = document.getElementById('altitude');
const timestampEl = document.getElementById('timestamp');

// ===== INITIALIZE MAP =====
function initMap() {
    // Initialize Leaflet map centered on default location
    map = L.map('map').setView([20, 0], 2);
    
    // Add OpenStreetMap tiles
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 19
    }).addTo(map);
    
    // Add dark mode style
    const darkTileLayer = L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        attribution: '© OpenStreetMap contributors © CARTO',
        maxZoom: 19
    });
    darkTileLayer.addTo(map);
}

// ===== CHECK GEOLOCATION SUPPORT =====
function checkGeolocationSupport() {
    if (!navigator.geolocation) {
        updateStatus('error', 'Geolocation is not supported by your browser');
        startBtn.disabled = true;
        return false;
    }
    return true;
}

// ===== UPDATE STATUS =====
function updateStatus(type, message) {
    statusBar.className = 'status-bar ' + type;
    statusText.textContent = message;
}

// ===== FORMAT COORDINATES =====
function formatCoordinate(coord, decimals = 6) {
    return coord ? coord.toFixed(decimals) : '--';
}

// ===== FORMAT TIMESTAMP =====
function formatTimestamp(timestamp) {
    const date = new Date(timestamp);
    return date.toLocaleTimeString() + ' ' + date.toLocaleDateString();
}

// ===== UPDATE LOCATION INFO =====
function updateLocationInfo(position) {
    const { latitude, longitude, accuracy, altitude, speed } = position.coords;
    const timestamp = position.timestamp;
    
    // Update info cards
    latitudeEl.textContent = formatCoordinate(latitude);
    longitudeEl.textContent = formatCoordinate(longitude);
    accuracyEl.textContent = accuracy ? `±${Math.round(accuracy)}m` : '--';
    speedEl.textContent = speed ? `${(speed * 3.6).toFixed(1)} km/h` : '0 km/h';
    altitudeEl.textContent = altitude ? `${Math.round(altitude)}m` : '--';
    timestampEl.textContent = formatTimestamp(timestamp);
    
    // Update map
    updateMap(latitude, longitude, accuracy);
    
    // Add to history
    addToHistory(position);
}

// ===== UPDATE MAP =====
function updateMap(lat, lng, accuracy) {
    const position = [lat, lng];
    
    // Remove existing marker if any
    if (marker) {
        map.removeLayer(marker);
    }
    
    // Create custom icon
    const customIcon = L.divIcon({
        className: 'custom-marker',
        html: '<div style="background: linear-gradient(135deg, #6366f1, #8b5cf6); width: 20px; height: 20px; border-radius: 50%; border: 3px solid white; box-shadow: 0 2px 10px rgba(0,0,0,0.3);"></div>',
        iconSize: [20, 20],
        iconAnchor: [10, 10]
    });
    
    // Add new marker
    marker = L.marker(position, { icon: customIcon }).addTo(map);
    
    // Add popup with location info
    marker.bindPopup(`
        <div style="font-family: 'Poppins', sans-serif;">
            <strong>Current Location</strong><br>
            Lat: ${formatCoordinate(lat)}<br>
            Lng: ${formatCoordinate(lng)}<br>
            Accuracy: ±${Math.round(accuracy)}m
        </div>
    `).openPopup();
    
    // Add accuracy circle
    L.circle(position, {
        radius: accuracy,
        color: '#6366f1',
        fillColor: '#6366f1',
        fillOpacity: 0.1,
        weight: 2
    }).addTo(map);
    
    // Center map on location
    map.setView(position, 15);
    
    // Update path
    updatePath(position);
}

// ===== UPDATE PATH =====
function updatePath(position) {
    if (locationHistory.length > 1) {
        const coordinates = locationHistory.map(loc => [loc.lat, loc.lng]);
        
        if (pathPolyline) {
            map.removeLayer(pathPolyline);
        }
        
        pathPolyline = L.polyline(coordinates, {
            color: '#8b5cf6',
            weight: 3,
            opacity: 0.7,
            smoothFactor: 1
        }).addTo(map);
    }
}

// ===== ADD TO HISTORY =====
function addToHistory(position) {
    const { latitude, longitude, accuracy } = position.coords;
    const timestamp = position.timestamp;
    
    const historyItem = {
        lat: latitude,
        lng: longitude,
        accuracy: accuracy,
        timestamp: timestamp
    };
    
    locationHistory.push(historyItem);
    
    // Keep only last 50 locations
    if (locationHistory.length > 50) {
        locationHistory.shift();
    }
    
    // Update history display
    updateHistoryDisplay();
}

// ===== UPDATE HISTORY DISPLAY =====
function updateHistoryDisplay() {
    if (locationHistory.length === 0) {
        historyList.innerHTML = '<p class="empty-state">No location history yet. Start tracking to see your movement.</p>';
        return;
    }
    
    // Show latest 10 items
    const recentHistory = locationHistory.slice(-10).reverse();
    
    historyList.innerHTML = recentHistory.map((item, index) => `
        <div class="history-item">
            <div class="history-item-header">
                <span class="history-time">${formatTimestamp(item.timestamp)}</span>
                <span style="color: var(--text-secondary); font-size: 0.9rem;">±${Math.round(item.accuracy)}m</span>
            </div>
            <div class="history-coords">
                📍 ${formatCoordinate(item.lat)}, ${formatCoordinate(item.lng)}
            </div>
        </div>
    `).join('');
}

// ===== START TRACKING =====
function startTracking() {
    if (!checkGeolocationSupport()) return;
    
    updateStatus('active', 'Acquiring location...');
    mapOverlay.classList.add('hidden');
    
    const options = {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0
    };
    
    // Start watching position
    watchId = navigator.geolocation.watchPosition(
        // Success callback
        (position) => {
            isTracking = true;
            updateStatus('active', 'Tracking active - Location updated');
            updateLocationInfo(position);
            
            // Update button states
            startBtn.disabled = true;
            stopBtn.disabled = false;
        },
        // Error callback
        (error) => {
            let errorMessage = 'Error getting location';
            
            switch(error.code) {
                case error.PERMISSION_DENIED:
                    errorMessage = 'Location permission denied. Please enable location access.';
                    break;
                case error.POSITION_UNAVAILABLE:
                    errorMessage = 'Location information unavailable.';
                    break;
                case error.TIMEOUT:
                    errorMessage = 'Location request timed out.';
                    break;
            }
            
            updateStatus('error', errorMessage);
            console.error('Geolocation error:', error);
        },
        options
    );
}

// ===== STOP TRACKING =====
function stopTracking() {
    if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
        isTracking = false;
        
        updateStatus('', 'Tracking stopped');
        
        // Update button states
        startBtn.disabled = false;
        stopBtn.disabled = true;
    }
}

// ===== CLEAR HISTORY =====
function clearHistory() {
    if (confirm('Are you sure you want to clear all location history?')) {
        locationHistory = [];
        updateHistoryDisplay();
        
        // Clear path from map
        if (pathPolyline) {
            map.removeLayer(pathPolyline);
            pathPolyline = null;
        }
        
        updateStatus('', 'History cleared');
    }
}

// ===== EVENT LISTENERS =====
startBtn.addEventListener('click', startTracking);
stopBtn.addEventListener('click', stopTracking);
clearBtn.addEventListener('click', clearHistory);

// ===== INITIALIZE APP =====
document.addEventListener('DOMContentLoaded', () => {
    initMap();
    checkGeolocationSupport();
    updateStatus('', 'Ready to track');
});

// ===== CLEANUP ON PAGE UNLOAD =====
window.addEventListener('beforeunload', () => {
    if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
    }
});
