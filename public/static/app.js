// J-Alert Disaster System Frontend
class JAlertSystem {
    constructor() {
        this.map = null;
        this.alertEnabled = true;
        this.layers = {
            disaster: null,
            cloud: null,
            rain: null
        };
        this.waveCanvas = null;
        this.waveCtx = null;
        this.waveAnimation = true;
        
        this.init();
    }

    init() {
        this.initMap();
        this.initWaveAnimation();
        this.initEventListeners();
        this.startRealTimeUpdates();
        this.updateTime();
        this.requestNotificationPermission();
        
        // Load initial data
        this.loadEarthquakeData();
        this.loadWeatherData();
    }

    // Map initialization with Leaflet and OpenStreetMap
    initMap() {
        this.map = L.map('map').setView([35.6762, 139.6503], 6); // Center on Japan
        
        // Add OpenStreetMap base layer
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap contributors'
        }).addTo(this.map);

        // Initialize layer groups
        this.layers.disaster = L.layerGroup().addTo(this.map);
        this.layers.cloud = L.layerGroup();
        this.layers.rain = L.layerGroup();
    }

    // Physical wave animation using Canvas and WebGL-like effects
    initWaveAnimation() {
        this.waveCanvas = document.getElementById('wave-canvas');
        this.waveCtx = this.waveCanvas.getContext('2d');
        
        this.waveParams = {
            amplitude: 30,
            frequency: 0.02,
            speed: 0.05,
            time: 0,
            waves: [
                { amplitude: 30, frequency: 0.02, phase: 0 },
                { amplitude: 20, frequency: 0.03, phase: Math.PI / 3 },
                { amplitude: 15, frequency: 0.025, phase: Math.PI / 2 }
            ]
        };

        this.animateWaves();
    }

    // Realistic wave physics animation
    animateWaves() {
        if (!this.waveAnimation) return;

        const canvas = this.waveCanvas;
        const ctx = this.waveCtx;
        const width = canvas.width;
        const height = canvas.height;

        // Clear canvas
        ctx.clearRect(0, 0, width, height);

        // Create gradient background (ocean depths)
        const gradient = ctx.createLinearGradient(0, 0, 0, height);
        gradient.addColorStop(0, '#001122');
        gradient.addColorStop(0.3, '#003366');
        gradient.addColorStop(0.7, '#005599');
        gradient.addColorStop(1, '#0077BB');
        
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, width, height);

        // Draw multiple wave layers for realistic effect
        this.waveParams.waves.forEach((wave, index) => {
            ctx.beginPath();
            ctx.moveTo(0, height);

            // Calculate wave points using sine function
            for (let x = 0; x <= width; x++) {
                const y = height / 2 + 
                    wave.amplitude * Math.sin(wave.frequency * x + this.waveParams.time + wave.phase) *
                    (1 + 0.3 * Math.sin(0.01 * x + this.waveParams.time * 0.5)); // Add complexity
                
                ctx.lineTo(x, y);
            }

            ctx.lineTo(width, height);
            ctx.closePath();

            // Different opacity and colors for each wave layer
            const alpha = 0.3 - index * 0.05;
            const blue = 200 + index * 20;
            ctx.fillStyle = `rgba(100, ${blue}, 255, ${alpha})`;
            ctx.fill();
        });

        // Add foam/whitecaps on wave peaks
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        
        for (let x = 0; x <= width; x += 5) {
            const mainWave = this.waveParams.waves[0];
            const y = height / 2 + mainWave.amplitude * Math.sin(mainWave.frequency * x + this.waveParams.time);
            
            // Add foam when wave is at peak
            if (Math.sin(mainWave.frequency * x + this.waveParams.time) > 0.7) {
                ctx.moveTo(x, y);
                ctx.lineTo(x + 3, y - 5);
            }
        }
        ctx.stroke();

        // Update wave animation time
        this.waveParams.time += this.waveParams.speed;

        // Continue animation
        requestAnimationFrame(() => this.animateWaves());
    }

    // Event listeners for controls
    initEventListeners() {
        // Alert toggle
        document.getElementById('alert-toggle').addEventListener('click', () => {
            this.toggleAlerts();
        });

        // Layer controls
        document.getElementById('disaster-layer').addEventListener('change', (e) => {
            this.toggleLayer('disaster', e.target.checked);
        });

        document.getElementById('cloud-layer').addEventListener('change', (e) => {
            this.toggleLayer('cloud', e.target.checked);
        });

        document.getElementById('rain-layer').addEventListener('change', (e) => {
            this.toggleLayer('rain', e.target.checked);
        });

        document.getElementById('wave-animation').addEventListener('change', (e) => {
            this.waveAnimation = e.target.checked;
            if (this.waveAnimation) {
                this.animateWaves();
            }
        });

        // Modal controls
        document.getElementById('close-modal').addEventListener('click', () => {
            this.closeModal();
        });

        // Click outside modal to close
        document.getElementById('disaster-modal').addEventListener('click', (e) => {
            if (e.target.id === 'disaster-modal') {
                this.closeModal();
            }
        });
    }

    // Toggle layer visibility
    toggleLayer(layerName, show) {
        if (show) {
            this.map.addLayer(this.layers[layerName]);
            this.loadLayerData(layerName);
        } else {
            this.map.removeLayer(this.layers[layerName]);
        }
    }

    // Load specific layer data
    async loadLayerData(layerName) {
        try {
            switch (layerName) {
                case 'cloud':
                    this.loadCloudLayer();
                    break;
                case 'rain':
                    this.loadRainLayer();
                    break;
            }
        } catch (error) {
            console.error(`Failed to load ${layerName} layer:`, error);
        }
    }

    // Load cloud layer from OpenWeatherMap
    loadCloudLayer() {
        const cloudTileLayer = L.tileLayer('/api/radar/clouds_new/{z}/{x}/{y}', {
            attribution: 'Cloud data © OpenWeatherMap',
            opacity: 0.6
        });
        
        this.layers.cloud.clearLayers();
        this.layers.cloud.addLayer(cloudTileLayer);
    }

    // Load rain layer from OpenWeatherMap
    loadRainLayer() {
        const rainTileLayer = L.tileLayer('/api/radar/precipitation_new/{z}/{x}/{y}', {
            attribution: 'Rain data © OpenWeatherMap',
            opacity: 0.7
        });
        
        this.layers.rain.clearLayers();
        this.layers.rain.addLayer(rainTileLayer);
    }

    // Load earthquake data from P2P Earthquake API
    async loadEarthquakeData() {
        try {
            const response = await axios.get('/api/earthquake');
            const earthquakes = response.data;

            // Clear existing disaster markers
            this.layers.disaster.clearLayers();

            earthquakes.forEach(eq => {
                if (eq.earthquake) {
                    const magnitude = eq.earthquake.maxScale;
                    const location = eq.earthquake.hypocenter;
                    
                    // Create marker based on magnitude
                    const color = this.getEarthquakeColor(magnitude);
                    const marker = L.circleMarker([location.latitude, location.longitude], {
                        radius: Math.max(5, magnitude * 2),
                        fillColor: color,
                        color: '#000',
                        weight: 1,
                        opacity: 1,
                        fillOpacity: 0.8
                    });

                    // Add popup with earthquake details
                    marker.bindPopup(`
                        <div class="text-gray-800">
                            <h3 class="font-bold text-lg mb-2">地震情報</h3>
                            <p><strong>最大震度:</strong> ${magnitude}</p>
                            <p><strong>マグニチュード:</strong> ${eq.earthquake.hypocenter.magnitude}</p>
                            <p><strong>震源地:</strong> ${location.name}</p>
                            <p><strong>発生時刻:</strong> ${dayjs(eq.earthquake.time).format('YYYY/MM/DD HH:mm:ss')}</p>
                            <button onclick="jalertSystem.showDisasterDetails('${eq.id}')" 
                                    class="mt-2 bg-blue-500 text-white px-3 py-1 rounded hover:bg-blue-600">
                                詳細を見る
                            </button>
                        </div>
                    `);

                    // Add click event for detailed view
                    marker.on('click', () => {
                        this.showDisasterDetails(eq);
                    });

                    this.layers.disaster.addLayer(marker);
                }
            });

            // Update recent disasters list
            this.updateRecentDisasters(earthquakes);

        } catch (error) {
            console.error('Failed to load earthquake data:', error);
            document.getElementById('recent-disasters').innerHTML = 
                '<div class="text-red-400">地震データの取得に失敗しました</div>';
        }
    }

    // Get color based on earthquake magnitude
    getEarthquakeColor(magnitude) {
        if (magnitude >= 60) return '#8B0000'; // 震度6以上 - 濃い赤
        if (magnitude >= 50) return '#FF0000'; // 震度5 - 赤
        if (magnitude >= 40) return '#FF6600'; // 震度4 - オレンジ
        if (magnitude >= 30) return '#FFFF00'; // 震度3 - 黄
        if (magnitude >= 20) return '#00FF00'; // 震度2 - 緑
        return '#0080FF'; // 震度1 - 青
    }

    // Show detailed disaster information
    showDisasterDetails(earthquake) {
        const modal = document.getElementById('disaster-modal');
        const details = document.getElementById('disaster-details');
        
        // Calculate damage level based on magnitude and intensity
        const damageLevel = this.calculateDamageLevel(earthquake.earthquake);
        
        details.innerHTML = `
            <div class="space-y-4">
                <div class="border-b pb-4">
                    <h4 class="text-lg font-semibold mb-2">基本情報</h4>
                    <div class="grid grid-cols-2 gap-4">
                        <div><strong>発生時刻:</strong> ${dayjs(earthquake.earthquake.time).format('YYYY年MM月DD日 HH:mm:ss')}</div>
                        <div><strong>最大震度:</strong> ${earthquake.earthquake.maxScale}</div>
                        <div><strong>マグニチュード:</strong> ${earthquake.earthquake.hypocenter.magnitude}</div>
                        <div><strong>震源地:</strong> ${earthquake.earthquake.hypocenter.name}</div>
                        <div><strong>深さ:</strong> ${earthquake.earthquake.hypocenter.depth}km</div>
                        <div><strong>被害レベル:</strong> <span class="font-bold text-red-600">${damageLevel.level} - ${damageLevel.description}</span></div>
                    </div>
                </div>
                
                <div class="border-b pb-4">
                    <h4 class="text-lg font-semibold mb-2">津波情報</h4>
                    <div class="text-gray-600">
                        ${earthquake.earthquake.domesticTsunami ? 
                          `<div class="text-red-600 font-bold">津波警報発令中</div>` : 
                          '<div>津波の心配はありません</div>'
                        }
                    </div>
                </div>
                
                <div class="border-b pb-4">
                    <h4 class="text-lg font-semibold mb-2">震度分布</h4>
                    <div class="max-h-40 overflow-y-auto">
                        ${earthquake.points ? earthquake.points.map(point => 
                            `<div class="flex justify-between py-1">
                                <span>${point.addr}</span>
                                <span class="font-bold" style="color: ${this.getEarthquakeColor(point.scale)}">${point.scale}</span>
                            </div>`
                        ).join('') : '<div class="text-gray-500">詳細な震度分布情報はありません</div>'}
                    </div>
                </div>
                
                <div class="text-sm text-gray-500">
                    <p>※ 被害レベルは震度とマグニチュードから推定された値です</p>
                    <p>データ提供: P2P地震情報</p>
                </div>
            </div>
        `;
        
        modal.classList.remove('hidden');
    }

    // Calculate damage level based on earthquake data
    calculateDamageLevel(earthquake) {
        const magnitude = parseFloat(earthquake.hypocenter.magnitude);
        const maxScale = earthquake.maxScale;
        
        // Damage level calculation logic
        if (maxScale >= 60 && magnitude >= 7.0) {
            return { level: 8, description: '国家規模被害' };
        } else if (maxScale >= 50 && magnitude >= 6.5) {
            return { level: 7, description: '経済的被害あり' };
        } else if (maxScale >= 50) {
            return { level: 6, description: '通信設備被害あり' };
        } else if (maxScale >= 45) {
            return { level: 5, description: '建物崩壊' };
        } else if (maxScale >= 40) {
            return { level: 4, description: '建物被害あり' };
        } else if (maxScale >= 30) {
            return { level: 3, description: 'インフラほぼ崩壊' };
        } else if (maxScale >= 20) {
            return { level: 2, description: 'インフラ影響あり' };
        } else {
            return { level: 1, description: '被害なし' };
        }
    }

    // Close modal
    closeModal() {
        document.getElementById('disaster-modal').classList.add('hidden');
    }

    // Update recent disasters list
    updateRecentDisasters(earthquakes) {
        const container = document.getElementById('recent-disasters');
        
        if (!earthquakes || earthquakes.length === 0) {
            container.innerHTML = '<div class="text-gray-400">最近の地震情報はありません</div>';
            return;
        }

        container.innerHTML = earthquakes.slice(0, 5).map(eq => {
            if (!eq.earthquake) return '';
            
            const time = dayjs(eq.earthquake.time).format('MM/DD HH:mm');
            const magnitude = eq.earthquake.maxScale;
            const location = eq.earthquake.hypocenter.name;
            const color = this.getEarthquakeColor(magnitude);
            
            return `
                <div class="bg-gray-700 p-4 rounded-lg cursor-pointer hover:bg-gray-600 transition-colors"
                     onclick="jalertSystem.showDisasterDetails(${JSON.stringify(eq).replace(/"/g, '&quot;')})">
                    <div class="flex justify-between items-center">
                        <div>
                            <div class="font-bold">${location}</div>
                            <div class="text-sm text-gray-300">${time}</div>
                        </div>
                        <div class="text-right">
                            <div class="font-bold" style="color: ${color}">震度${magnitude}</div>
                            <div class="text-sm">M${eq.earthquake.hypocenter.magnitude}</div>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }

    // Load current weather data
    async loadWeatherData() {
        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(async (position) => {
                const lat = position.coords.latitude;
                const lon = position.coords.longitude;
                
                try {
                    const response = await axios.get(`/api/weather/${lat}/${lon}`);
                    this.updateWeatherDisplay(response.data);
                } catch (error) {
                    console.error('Failed to load weather data:', error);
                    document.getElementById('current-weather').innerHTML = 
                        '<div class="text-red-400">天候データの取得に失敗しました</div>';
                }
            });
        } else {
            document.getElementById('current-weather').innerHTML = 
                '<div class="text-yellow-400">位置情報が利用できません</div>';
        }
    }

    // Update weather display
    updateWeatherDisplay(weather) {
        if (weather.error) {
            document.getElementById('current-weather').innerHTML = 
                '<div class="text-yellow-400">天候データは有料APIキーが必要です</div>';
            return;
        }

        const container = document.getElementById('current-weather');
        container.innerHTML = `
            <div class="space-y-3">
                <div class="flex items-center justify-between">
                    <div class="text-2xl font-bold">${Math.round(weather.main.temp)}°C</div>
                    <div class="text-sm">${weather.weather[0].description}</div>
                </div>
                <div class="grid grid-cols-2 gap-4 text-sm">
                    <div>湿度: ${weather.main.humidity}%</div>
                    <div>気圧: ${weather.main.pressure} hPa</div>
                    <div>風速: ${weather.wind.speed} m/s</div>
                    <div>視界: ${weather.visibility / 1000} km</div>
                </div>
                <div class="text-xs text-gray-400">${weather.name}</div>
            </div>
        `;
    }

    // Request notification permission
    requestNotificationPermission() {
        if ('Notification' in window && 'serviceWorker' in navigator) {
            Notification.requestPermission().then(permission => {
                if (permission === 'granted') {
                    console.log('Notification permission granted');
                }
            });
        }
    }

    // Toggle alert system
    toggleAlerts() {
        this.alertEnabled = !this.alertEnabled;
        const button = document.getElementById('alert-toggle');
        
        if (this.alertEnabled) {
            button.textContent = '🔔 アラート有効';
            button.className = 'bg-yellow-500 hover:bg-yellow-600 text-black px-4 py-2 rounded-lg font-bold';
        } else {
            button.textContent = '🔕 アラート無効';
            button.className = 'bg-gray-500 hover:bg-gray-600 text-white px-4 py-2 rounded-lg font-bold';
        }
    }

    // Show J-Alert notification
    showAlert(message, type = 'earthquake') {
        if (!this.alertEnabled) return;

        // Browser notification
        if (Notification.permission === 'granted') {
            new Notification('J-アラート', {
                body: message,
                icon: '/static/alert-icon.png',
                tag: type,
                requireInteraction: true
            });
        }

        // In-page alert banner
        const banner = document.getElementById('alert-banner');
        const messageEl = document.getElementById('alert-message');
        
        messageEl.textContent = message;
        banner.classList.remove('hidden');
        
        // Auto-hide after 10 seconds
        setTimeout(() => {
            banner.classList.add('hidden');
        }, 10000);

        // Play alert sound (if available)
        try {
            const audio = new Audio('/static/alert-sound.mp3');
            audio.play();
        } catch (error) {
            console.log('Alert sound not available');
        }
    }

    // Start real-time updates
    startRealTimeUpdates() {
        // Update earthquake data every 30 seconds
        setInterval(() => {
            this.loadEarthquakeData();
        }, 30000);

        // Update weather data every 5 minutes
        setInterval(() => {
            this.loadWeatherData();
        }, 300000);
    }

    // Update current time display
    updateTime() {
        const timeEl = document.getElementById('current-time');
        const now = new Date();
        timeEl.textContent = now.toLocaleString('ja-JP');
        
        setTimeout(() => this.updateTime(), 1000);
    }
}

// Initialize the system when page loads
let jalertSystem;
document.addEventListener('DOMContentLoaded', () => {
    jalertSystem = new JAlertSystem();
});

// Service Worker registration for background operation
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/static/sw.js')
        .then(registration => console.log('SW registered'))
        .catch(error => console.log('SW registration failed'));
}