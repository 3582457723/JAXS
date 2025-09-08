import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { serveStatic } from 'hono/cloudflare-workers'

const app = new Hono()

// Enable CORS for frontend-backend communication
app.use('/api/*', cors())

// Serve static files from public directory
app.use('/static/*', serveStatic({ root: './public' }))

// API Routes for disaster and weather data
app.get('/api/earthquake', async (c) => {
  try {
    // P2P地震情報APIから地震情報を取得
    const response = await fetch('https://api.p2pquake.net/v2/history?codes=551&limit=10')
    const data = await response.json()
    return c.json(data)
  } catch (error) {
    return c.json({ error: 'Failed to fetch earthquake data' }, 500)
  }
})

app.get('/api/weather/:lat/:lon', async (c) => {
  const { lat, lon } = c.req.param()
  try {
    // OpenWeatherMap APIから天気情報を取得（無料プランのため、APIキーが必要）
    const apiKey = 'demo' // 実際のAPIキーに置き換える必要があります
    const response = await fetch(
      `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${apiKey}&units=metric&lang=ja`
    )
    const data = await response.json()
    return c.json(data)
  } catch (error) {
    return c.json({ error: 'Failed to fetch weather data' }, 500)
  }
})

app.get('/api/radar/:layer/:z/:x/:y', async (c) => {
  const { layer, z, x, y } = c.req.param()
  try {
    // OpenWeatherMap の無料レーダー画像タイル
    const apiKey = 'demo'
    const response = await fetch(
      `https://tile.openweathermap.org/map/${layer}/${z}/${x}/${y}.png?appid=${apiKey}`
    )
    const data = await response.arrayBuffer()
    return new Response(data, {
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': 'public, max-age=300'
      }
    })
  } catch (error) {
    return c.json({ error: 'Failed to fetch radar data' }, 500)
  }
})

// WebSocket endpoint for real-time notifications (for future implementation)
app.get('/api/alerts/subscribe', (c) => {
  return c.json({ 
    message: 'WebSocket endpoint for real-time J-Alert notifications',
    status: 'coming_soon'
  })
})

// Default route - Main application page
app.get('/', (c) => {
  return c.html(`
    <!DOCTYPE html>
    <html lang="ja">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>J-アラート 災害情報システム</title>
        
        <!-- Tailwind CSS -->
        <script src="https://cdn.tailwindcss.com"></script>
        
        <!-- Leaflet Map -->
        <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
        <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
        
        <!-- Font Awesome Icons -->
        <link href="https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.4.0/css/all.min.css" rel="stylesheet">
        
        <!-- Chart.js for data visualization -->
        <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
        
        <!-- Axios for HTTP requests -->
        <script src="https://cdn.jsdelivr.net/npm/axios@1.6.0/dist/axios.min.js"></script>
        
        <!-- Day.js for date handling -->
        <script src="https://cdn.jsdelivr.net/npm/dayjs@1.11.10/dayjs.min.js"></script>
        
        <!-- Custom CSS -->
        <link href="/static/styles.css" rel="stylesheet">
        
        <style>
          .wave-animation {
            background: linear-gradient(45deg, #006994, #0099cc, #00b3e6, #33ccff);
            background-size: 400% 400%;
            animation: waveGradient 4s ease-in-out infinite;
          }
          
          @keyframes waveGradient {
            0%, 100% { background-position: 0% 50%; }
            50% { background-position: 100% 50%; }
          }
          
          .alert-flash {
            animation: alertBlink 1s infinite;
          }
          
          @keyframes alertBlink {
            0%, 100% { opacity: 1; }
            50% { opacity: 0.5; }
          }
          
          #map {
            height: 500px;
            border-radius: 8px;
            box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
          }
          
          .disaster-info-window {
            background: white;
            border-radius: 8px;
            box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1);
            max-width: 600px;
            max-height: 80vh;
            overflow-y: auto;
          }
        </style>
    </head>
    <body class="bg-gray-900 text-white min-h-screen">
        <!-- Header -->
        <header class="bg-red-800 shadow-lg">
            <div class="max-w-7xl mx-auto px-4 py-4">
                <div class="flex items-center justify-between">
                    <h1 class="text-3xl font-bold flex items-center">
                        <i class="fas fa-exclamation-triangle mr-3 text-yellow-400"></i>
                        J-アラート 災害情報システム
                    </h1>
                    <div class="flex space-x-4">
                        <button id="alert-toggle" class="bg-yellow-500 hover:bg-yellow-600 text-black px-4 py-2 rounded-lg font-bold">
                            <i class="fas fa-bell mr-2"></i>
                            アラート有効
                        </button>
                        <div class="text-right">
                            <div id="current-time" class="text-lg font-mono"></div>
                            <div class="text-sm text-red-200">リアルタイム監視中</div>
                        </div>
                    </div>
                </div>
            </div>
        </header>

        <!-- Alert Banner -->
        <div id="alert-banner" class="hidden bg-red-600 text-white py-2 px-4 text-center alert-flash">
            <div class="flex items-center justify-center">
                <i class="fas fa-siren mr-3 text-2xl"></i>
                <span id="alert-message" class="text-lg font-bold"></span>
                <i class="fas fa-siren ml-3 text-2xl"></i>
            </div>
        </div>

        <div class="max-w-7xl mx-auto px-4 py-6">
            <!-- Control Panel -->
            <div class="bg-gray-800 rounded-lg p-6 mb-6 shadow-xl">
                <h2 class="text-xl font-bold mb-4 flex items-center">
                    <i class="fas fa-layer-group mr-2 text-blue-400"></i>
                    レイヤー制御
                </h2>
                <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <label class="flex items-center space-x-2 cursor-pointer">
                        <input type="checkbox" id="disaster-layer" checked class="w-4 h-4 text-red-600">
                        <span><i class="fas fa-exclamation-triangle mr-1 text-red-400"></i>災害情報</span>
                    </label>
                    <label class="flex items-center space-x-2 cursor-pointer">
                        <input type="checkbox" id="cloud-layer" class="w-4 h-4 text-blue-600">
                        <span><i class="fas fa-cloud mr-1 text-blue-400"></i>雲</span>
                    </label>
                    <label class="flex items-center space-x-2 cursor-pointer">
                        <input type="checkbox" id="rain-layer" class="w-4 h-4 text-green-600">
                        <span><i class="fas fa-cloud-rain mr-1 text-green-400"></i>雨量</span>
                    </label>
                    <label class="flex items-center space-x-2 cursor-pointer">
                        <input type="checkbox" id="wave-animation" checked class="w-4 h-4 text-cyan-600">
                        <span><i class="fas fa-water mr-1 text-cyan-400"></i>波アニメーション</span>
                    </label>
                </div>
            </div>

            <!-- Map Container -->
            <div class="bg-gray-800 rounded-lg p-6 mb-6 shadow-xl">
                <h2 class="text-xl font-bold mb-4 flex items-center">
                    <i class="fas fa-map mr-2 text-green-400"></i>
                    災害・天候マップ
                </h2>
                <div id="map"></div>
            </div>

            <!-- Wave Animation Canvas -->
            <div class="bg-gray-800 rounded-lg p-6 mb-6 shadow-xl">
                <h2 class="text-xl font-bold mb-4 flex items-center">
                    <i class="fas fa-water mr-2 text-cyan-400"></i>
                    物理的波シミュレーション
                </h2>
                <canvas id="wave-canvas" width="800" height="300" class="w-full bg-gradient-to-b from-blue-900 to-blue-700 rounded-lg"></canvas>
            </div>

            <!-- Recent Disasters -->
            <div class="bg-gray-800 rounded-lg p-6 mb-6 shadow-xl">
                <h2 class="text-xl font-bold mb-4 flex items-center">
                    <i class="fas fa-history mr-2 text-orange-400"></i>
                    最近の災害情報
                </h2>
                <div id="recent-disasters" class="space-y-4">
                    <div class="text-gray-400">読み込み中...</div>
                </div>
            </div>

            <!-- Weather Information -->
            <div class="grid md:grid-cols-2 gap-6">
                <div class="bg-gray-800 rounded-lg p-6 shadow-xl">
                    <h2 class="text-xl font-bold mb-4 flex items-center">
                        <i class="fas fa-thermometer-half mr-2 text-yellow-400"></i>
                        現在の天候
                    </h2>
                    <div id="current-weather" class="text-gray-400">
                        位置情報を取得中...
                    </div>
                </div>

                <div class="bg-gray-800 rounded-lg p-6 shadow-xl">
                    <h2 class="text-xl font-bold mb-4 flex items-center">
                        <i class="fas fa-chart-line mr-2 text-purple-400"></i>
                        統計情報
                    </h2>
                    <canvas id="stats-chart" width="300" height="200"></canvas>
                </div>
            </div>
        </div>

        <!-- Disaster Detail Modal -->
        <div id="disaster-modal" class="fixed inset-0 bg-black bg-opacity-50 hidden z-50 flex items-center justify-center">
            <div class="disaster-info-window m-4 p-6">
                <div class="flex justify-between items-center mb-4">
                    <h3 class="text-xl font-bold text-gray-800">災害詳細情報</h3>
                    <button id="close-modal" class="text-gray-500 hover:text-gray-700">
                        <i class="fas fa-times text-xl"></i>
                    </button>
                </div>
                <div id="disaster-details" class="text-gray-700">
                    <!-- 災害詳細情報がここに表示される -->
                </div>
            </div>
        </div>

        <!-- JavaScript -->
        <script src="/static/app.js"></script>
    </body>
    </html>
  `)
})

export default app