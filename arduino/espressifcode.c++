#include "config.h"
#include <WiFi.h>
#include <WebSocketsServer.h>
#include <ArduinoJson.h>
#include <ESPDMX.h>

#if ENABLE_OTA_UPDATES
#include <ArduinoOTA.h>
#endif

#if USE_WIFI_MANAGER
#include <WiFiManager.h>
#endif

// Global objects
WebSocketsServer webSocket = WebSocketsServer(WEBSOCKET_PORT);
TaskHandle_t dmxTaskHandle = NULL;
TaskHandle_t websocketTaskHandle = NULL;

// DMX data
uint8_t dmxUniverse[DMX_MAX_CHANNELS + 1] = {0}; // +1 for start code
volatile bool dmxDataUpdated = false;
SemaphoreHandle_t dmxMutex;

// Status tracking
bool wifiConnected = false;
bool clientConnected = false;
unsigned long lastHeartbeat = 0;
unsigned long bootTime = 0;

void setup() {
  Serial.begin(SERIAL_BAUD_RATE);
  delay(1000);
  
  bootTime = millis();
  printStartupBanner();
  
  // Initialize hardware
  initializeHardware();
  
  // Initialize WiFi
  initializeWiFi();
  
  // Initialize DMX
  initializeDMX();
  
  // Initialize WebSocket
  initializeWebSocket();
  
  #if ENABLE_OTA_UPDATES
  initializeOTA();
  #endif
  
  // Create FreeRTOS tasks
  createTasks();
  
  Serial.println("🚀 ESP32 DMX Controller ready!");
  printSystemInfo();
}

void loop() {
  // Main loop handles OTA and basic monitoring
  #if ENABLE_OTA_UPDATES
  ArduinoOTA.handle();
  #endif
  
  // Monitor system health
  monitorSystem();
  
  delay(100);
}

void printStartupBanner() {
  Serial.println("\n" + String("=").substring(0, 50));
  Serial.println("🎭 " + String(DEVICE_NAME) + " v" + String(FIRMWARE_VERSION));
  Serial.println("📡 DMX WebSocket Controller");
  Serial.println("🔧 " + String(MANUFACTURER));
  Serial.println(String("=").substring(0, 50));
}

void initializeHardware() {
  Serial.println("🔧 Initializing hardware...");
  
  // Status LED
  pinMode(STATUS_LED_PIN, OUTPUT);
  digitalWrite(STATUS_LED_PIN, LOW);
  
  // Create mutex for DMX data protection
  dmxMutex = xSemaphoreCreateMutex();
  if (dmxMutex == NULL) {
    Serial.println("❌ Failed to create DMX mutex!");
    ESP.restart();
  }
  
  Serial.println("✅ Hardware initialized");
}

void initializeWiFi() {
  Serial.println("📶 Connecting to WiFi...");
  
  #if USE_WIFI_MANAGER
  WiFiManager wm;
  bool res = wm.autoConnect(DEVICE_NAME);
  if (!res) {
    Serial.println("❌ WiFi connection failed!");
    ESP.restart();
  }
  #else
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  WiFi.setHostname(MDNS_HOSTNAME);
  
  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < 30) {
    delay(500);
    Serial.print(".");
    attempts++;
    digitalWrite(STATUS_LED_PIN, !digitalRead(STATUS_LED_PIN));
  }
  #endif
  
  if (WiFi.status() == WL_CONNECTED) {
    wifiConnected = true;
    Serial.println("\n✅ WiFi connected!");
    Serial.println("📍 IP: " + WiFi.localIP().toString());
    Serial.println("🔗 WebSocket: ws://" + WiFi.localIP().toString() + ":" + String(WEBSOCKET_PORT));
    digitalWrite(STATUS_LED_PIN, HIGH);
  } else {
    Serial.println("\n❌ WiFi connection failed!");
    // Continue anyway for debugging
  }
}

void initializeDMX() {
  Serial.println("🎪 Initializing DMX...");
  
  // Initialize ESPDMX
  DMX.begin(DMX_TX_PIN, DMX_MAX_CHANNELS);
  
  // Clear universe
  memset(dmxUniverse, 0, sizeof(dmxUniverse));
  dmxUniverse[0] = 0; // Start code
  
  Serial.println("✅ DMX initialized on GPIO " + String(DMX_TX_PIN));
}

void initializeWebSocket() {
  Serial.println("🌐 Starting WebSocket server...");
  
  webSocket.begin();
  webSocket.onEvent(webSocketEvent);
  webSocket.enableHeartbeat(HEARTBEAT_INTERVAL_MS, 3000, 2);
  
  Serial.println("✅ WebSocket server running on port " + String(WEBSOCKET_PORT));
}

#if ENABLE_OTA_UPDATES
void initializeOTA() {
  Serial.println("🔄 Initializing OTA updates...");
  
  ArduinoOTA.setHostname(MDNS_HOSTNAME);
  ArduinoOTA.setPassword(OTA_PASSWORD);
  
  ArduinoOTA.onStart([]() {
    Serial.println("🔄 OTA Update starting...");
  });
  
  ArduinoOTA.onEnd([]() {
    Serial.println("\n✅ OTA Update complete!");
  });
  
  ArduinoOTA.onProgress([](unsigned int progress, unsigned int total) {
    Serial.printf("📈 Progress: %u%%\r", (progress / (total / 100)));
  });
  
  ArduinoOTA.onError([](ota_error_t error) {
    Serial.printf("❌ OTA Error[%u]: ", error);
    if (error == OTA_AUTH_ERROR) Serial.println("Auth Failed");
    else if (error == OTA_BEGIN_ERROR) Serial.println("Begin Failed");
    else if (error == OTA_CONNECT_ERROR) Serial.println("Connect Failed");
    else if (error == OTA_RECEIVE_ERROR) Serial.println("Receive Failed");
    else if (error == OTA_END_ERROR) Serial.println("End Failed");
  });
  
  ArduinoOTA.begin();
  Serial.println("✅ OTA updates enabled");
}
#endif

void createTasks() {
  Serial.println("⚙️ Creating FreeRTOS tasks...");
  
  // DMX output task
  xTaskCreatePinnedToCore(
    dmxTask,                // Function
    "DMX_Task",             // Name
    4096,                   // Stack size
    NULL,                   // Parameters
    DMX_TASK_PRIORITY,      // Priority
    &dmxTaskHandle,         // Handle
    CORE_DMX_TASK           // Core
  );
  
  // WebSocket handling task
  xTaskCreatePinnedToCore(
    websocketTask,          // Function
    "WebSocket_Task",       // Name
    8192,                   // Stack size
    NULL,                   // Parameters
    WEBSOCKET_TASK_PRIORITY, // Priority
    &websocketTaskHandle,   // Handle
    CORE_WEBSOCKET_TASK     // Core
  );
  
  if (dmxTaskHandle == NULL || websocketTaskHandle == NULL) {
    Serial.println("❌ Failed to create tasks!");
    ESP.restart();
  }
  
  Serial.println("✅ Tasks created successfully");
}

// DMX output task - runs on dedicated core
void dmxTask(void* parameter) {
  Serial.println("🎪 DMX task started on core " + String(xPortGetCoreID()));
  
  TickType_t xLastWakeTime = xTaskGetTickCount();
  const TickType_t xPeriod = pdMS_TO_TICKS(1000 / DMX_UPDATE_RATE_FPS);
  
  while (true) {
    vTaskDelayUntil(&xLastWakeTime, xPeriod);
    
    if (xSemaphoreTake(dmxMutex, pdMS_TO_TICKS(10)) == pdTRUE) {
      if (dmxDataUpdated) {
        // Update DMX output
        for (int i = 1; i <= DMX_MAX_CHANNELS; i++) {
          DMX.write(i, dmxUniverse[i]);
        }
        DMX.update();
        
        dmxDataUpdated = false;
        
        #if DEBUG_DMX_DATA
        if (dmxUniverse[1] > 0 || dmxUniverse[2] > 0) { // Only print if there's data
          Serial.printf("DMX: CH1=%d CH2=%d CH3=%d CH4=%d\n", 
                       dmxUniverse[1], dmxUniverse[2], dmxUniverse[3], dmxUniverse[4]);
        }
        #endif
      }
      xSemaphoreGive(dmxMutex);
    }
  }
}

// WebSocket handling task
void websocketTask(void* parameter) {
  Serial.println("🌐 WebSocket task started on core " + String(xPortGetCoreID()));
  
  while (true) {
    webSocket.loop();
    
    // Send periodic heartbeat
    if (clientConnected && millis() - lastHeartbeat > HEARTBEAT_INTERVAL_MS) {
      sendHeartbeat();
      lastHeartbeat = millis();
    }
    
    vTaskDelay(pdMS_TO_TICKS(10)); // Small delay
  }
}

void webSocketEvent(uint8_t num, WStype_t type, uint8_t* payload, size_t length) {
  switch (type) {
    case WStype_DISCONNECTED:
      handleClientDisconnected(num);
      break;
      
    case WStype_CONNECTED:
      handleClientConnected(num, payload);
      break;
      
    case WStype_BIN:
      handleBinaryData(num, payload, length);
      break;
      
    case WStype_TEXT:
      handleTextData(num, payload, length);
      break;
      
    case WStype_ERROR:
      Serial.printf("❌ [%u] WebSocket Error: %s\n", num, payload);
      break;
      
    case WStype_FRAGMENT_TEXT_START:
    case WStype_FRAGMENT_BIN_START:
    case WStype_FRAGMENT:
    case WStype_FRAGMENT_FIN:
      Serial.printf("⚠️ [%u] Fragmented message received\n", num);
      break;
      
    default:
      break;
  }
}

void handleClientConnected(uint8_t num, uint8_t* payload) {
  IPAddress ip = webSocket.remoteIP(num);
  Serial.printf("✅ [%u] Client connected from %d.%d.%d.%d\n", 
                num, ip[0], ip[1], ip[2], ip[3]);
  
  clientConnected = true;
  digitalWrite(STATUS_LED_PIN, HIGH);
  
  // Send welcome message with system info
  DynamicJsonDocument doc(512);
  doc["type"] = "connection";
  doc["status"] = "connected";
  doc["device"] = DEVICE_NAME;
  doc["firmware"] = FIRMWARE_VERSION;
  doc["manufacturer"] = MANUFACTURER;
  doc["dmx_channels"] = DMX_MAX_CHANNELS;
  doc["dmx_pin"] = DMX_TX_PIN;
  doc["update_rate"] = DMX_UPDATE_RATE_FPS;
  doc["ip"] = WiFi.localIP().toString();
  doc["mac"] = WiFi.macAddress();
  doc["uptime"] = millis() - bootTime;
  doc["free_heap"] = ESP.getFreeHeap();
  doc["timestamp"] = millis();
  
  String response;
  serializeJson(doc, response);
  webSocket.sendTXT(num, response);
  
  #if DEBUG_WEBSOCKET
  Serial.println("📤 Sent connection confirmation");
  #endif
}

void handleClientDisconnected(uint8_t num) {
  Serial.printf("❌ [%u] Client disconnected\n", num);
  
  // Check if any clients are still connected
  clientConnected = (webSocket.connectedClients() > 0);
  
  if (!clientConnected) {
    digitalWrite(STATUS_LED_PIN, wifiConnected ? HIGH : LOW);
    
    #if AUTO_BLACKOUT_ON_DISCONNECT
    Serial.println("🌑 Auto blackout - all clients disconnected");
    blackoutDMX();
    #endif
  }
}

void handleBinaryData(uint8_t num, uint8_t* payload, size_t length) {
  #if DEBUG_WEBSOCKET
  Serial.printf("📥 [%u] Binary data: %u bytes\n", num, length);
  #endif
  
  // Expected DMX packet format: [start_code][512_channels][end_marker]
  if (length == 514) { // 1 start + 512 channels + 1 end
    if (payload[0] == 0 && payload[513] == 255) {
      // Take mutex and update DMX data
      if (xSemaphoreTake(dmxMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
        memcpy(dmxUniverse, payload, 514);
        dmxDataUpdated = true;
        xSemaphoreGive(dmxMutex);
        
        // Send acknowledgment
        DynamicJsonDocument ack(100);
        ack["type"] = "dmx_ack";
        ack["status"] = "received";
        ack["channels"] = 512;
        ack["timestamp"] = millis();
        
        String ackStr;
        serializeJson(ack, ackStr);
        webSocket.sendTXT(num, ackStr);
        
        #if DEBUG_DMX_DATA
        Serial.printf("📊 DMX updated - Sample: %d,%d,%d,%d\n", 
                     payload[1], payload[2], payload[3], payload[4]);
        #endif
      } else {
        Serial.println("⚠️ Failed to acquire DMX mutex");
        sendErrorResponse(num, "mutex_timeout", "Failed to update DMX data");
      }
    } else {
      Serial.printf("❌ Invalid packet markers: start=%d, end=%d\n", payload[0], payload[513]);
      sendErrorResponse(num, "invalid_packet", "Invalid DMX packet format");
    }
  } else {
    Serial.printf("❌ Invalid packet size: %u (expected 514)\n", length);
    sendErrorResponse(num, "invalid_size", "Invalid packet size");
  }
}

void handleTextData(uint8_t num, uint8_t* payload, size_t length) {
  #if DEBUG_WEBSOCKET
  Serial.printf("📥 [%u] Text: %s\n", num, payload);
  #endif
  
  // Parse JSON command
  DynamicJsonDocument doc(MAX_PACKET_SIZE);
  DeserializationError error = deserializeJson(doc, payload, length);
  
  if (error) {
    Serial.printf("❌ JSON parsing failed: %s\n", error.c_str());
    sendErrorResponse(num, "json_error", "Invalid JSON format");
    return;
  }
  
  String command = doc["command"];
  
  if (command == "ping") {
    handlePingCommand(num, doc);
  }
  else if (command == "blackout") {
    handleBlackoutCommand(num);
  }
  else if (command == "full_on") {
    handleFullOnCommand(num);
  }
  else if (command == "set_channel") {
    handleSetChannelCommand(num, doc);
  }
  else if (command == "set_channels") {
    handleSetChannelsCommand(num, doc);
  }
  else if (command == "get_status") {
    handleGetStatusCommand(num);
  }
  else if (command == "get_universe") {
    handleGetUniverseCommand(num);
  }
  else if (command == "restart") {
    handleRestartCommand(num);
  }
  else {
    Serial.printf("❌ Unknown command: %s\n", command.c_str());
    sendErrorResponse(num, "unknown_command", "Command not recognized");
  }
}

void handlePingCommand(uint8_t num, DynamicJsonDocument& doc) {
  DynamicJsonDocument response(200);
  response["type"] = "pong";
  response["client_timestamp"] = doc["timestamp"];
  response["server_timestamp"] = millis();
  response["uptime"] = millis() - bootTime;
  
  String responseStr;
  serializeJson(response, responseStr);
  webSocket.sendTXT(num, responseStr);
}

void handleBlackoutCommand(uint8_t num) {
  Serial.println("🌑 Executing blackout");
  blackoutDMX();
  sendCommandAck(num, "blackout", "executed");
}

void handleFullOnCommand(uint8_t num) {
  Serial.println("🌞 Executing full on");
  fullOnDMX();
  sendCommandAck(num, "full_on", "executed");
}

void handleSetChannelCommand(uint8_t num, DynamicJsonDocument& doc) {
  int channel = doc["channel"];
  int value = doc["value"];
  
  if (channel >= 1 && channel <= DMX_MAX_CHANNELS && value >= 0 && value <= 255) {
    if (xSemaphoreTake(dmxMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
      dmxUniverse[channel] = value;
      dmxDataUpdated = true;
      xSemaphoreGive(dmxMutex);
      
      Serial.printf("📝 Channel %d = %d\n", channel, value);
      
      DynamicJsonDocument response(200);
      response["type"] = "command_ack";
      response["command"] = "set_channel";
      response["channel"] = channel;
      response["value"] = value;
      response["status"] = "executed";
      
      String responseStr;
      serializeJson(response, responseStr);
      webSocket.sendTXT(num, responseStr);
    } else {
      sendErrorResponse(num, "mutex_timeout", "Failed to set channel");
    }
  } else {
    sendErrorResponse(num, "invalid_parameters", "Invalid channel or value");
  }
}

void handleSetChannelsCommand(uint8_t num, DynamicJsonDocument& doc) {
  JsonArray channels = doc["channels"];
  
  if (channels.isNull()) {
    sendErrorResponse(num, "missing_channels", "Channels array required");
    return;
  }
  
  if (xSemaphoreTake(dmxMutex, pdMS_TO_TICKS(100)) == pdTRUE) {
    int updated = 0;
    
    for (JsonVariant item : channels) {
      int channel = item["channel"];
      int value = item["value"];
      
      if (channel >= 1 && channel <= DMX_MAX_CHANNELS && value >= 0 && value <= 255) {
        dmxUniverse[channel] = value;
        updated++;
      }
    }
    
    if (updated > 0) {
      dmxDataUpdated = true;
    }
    
    xSemaphoreGive(dmxMutex);
    
    DynamicJsonDocument response(200);
    response["type"] = "command_ack";
    response["command"] = "set_channels";
    response["updated"] = updated;
    response["total"] = channels.size();
    response["status"] = "executed";
    
    String responseStr;
    serializeJson(response, responseStr);
    webSocket.sendTXT(num, responseStr);
  } else {
    sendErrorResponse(num, "mutex_timeout", "Failed to set channels");
  }
}

void handleGetStatusCommand(uint8_t num) {
  DynamicJsonDocument status(600);
  status["type"] = "status";
  status["device"] = DEVICE_NAME;
  status["firmware"] = FIRMWARE_VERSION;
  status["connected"] = clientConnected;
  status["wifi_connected"] = wifiConnected;
  status["wifi_rssi"] = WiFi.RSSI();
  status["ip"] = WiFi.localIP().toString();
  status["mac"] = WiFi.macAddress();
  status["hostname"] = WiFi.getHostname();
  status["uptime"] = millis() - bootTime;
  status["free_heap"] = ESP.getFreeHeap();
  status["min_free_heap"] = ESP.getMinFreeHeap();
  status["chip_model"] = ESP.getChipModel();
  status["chip_revision"] = ESP.getChipRevision();
  status["cpu_freq"] = ESP.getCpuFreqMHz();
  status["flash_size"] = ESP.getFlashChipSize();
  status["dmx_pin"] = DMX_TX_PIN;
  status["dmx_channels"] = DMX_MAX_CHANNELS;
  status["dmx_rate"] = DMX_UPDATE_RATE_FPS;
  status["websocket_clients"] = webSocket.connectedClients();
  status["timestamp"] = millis();
  
  String statusStr;
  serializeJson(status, statusStr);
  webSocket.sendTXT(num, statusStr);
}

void handleGetUniverseCommand(uint8_t num) {
  // Send current DMX universe data
  DynamicJsonDocument response(1024);
  response["type"] = "universe_data";
  
  JsonArray data = response.createNestedArray("channels");
  
  if (xSemaphoreTake(dmxMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
    // Send first 64 channels to avoid packet size issues
    for (int i = 1; i <= 64; i++) {
      data.add(dmxUniverse[i]);
    }
    xSemaphoreGive(dmxMutex);
    
    response["start_channel"] = 1;
    response["channel_count"] = 64;
    response["timestamp"] = millis();
    
    String responseStr;
    serializeJson(response, responseStr);
    webSocket.sendTXT(num, responseStr);
  } else {
    sendErrorResponse(num, "mutex_timeout", "Failed to read universe");
  }
}

void handleRestartCommand(uint8_t num) {
  Serial.println("🔄 Restart requested by client");
  
  DynamicJsonDocument response(100);
  response["type"] = "command_ack";
  response["command"] = "restart";
  response["status"] = "restarting";
  response["message"] = "ESP32 will restart in 2 seconds";
  
  String responseStr;
  serializeJson(response, responseStr);
  webSocket.sendTXT(num, responseStr);
  
  delay(2000);
  ESP.restart();
}

void blackoutDMX() {
  if (xSemaphoreTake(dmxMutex, pdMS_TO_TICKS(100)) == pdTRUE) {
    memset(&dmxUniverse[1], 0, DMX_MAX_CHANNELS);
    dmxDataUpdated = true;
    xSemaphoreGive(dmxMutex);
  }
}

void fullOnDMX() {
  if (xSemaphoreTake(dmxMutex, pdMS_TO_TICKS(100)) == pdTRUE) {
    memset(&dmxUniverse[1], 255, DMX_MAX_CHANNELS);
    dmxDataUpdated = true;
    xSemaphoreGive(dmxMutex);
  }
}

void sendCommandAck(uint8_t num, const char* command, const char* status) {
  DynamicJsonDocument response(150);
  response["type"] = "command_ack";
  response["command"] = command;
  response["status"] = status;
  response["timestamp"] = millis();
  
  String responseStr;
  serializeJson(response, responseStr);
  webSocket.sendTXT(num, responseStr);
}

void sendErrorResponse(uint8_t num, const char* error_code, const char* message) {
  DynamicJsonDocument error(200);
  error["type"] = "error";
  error["error_code"] = error_code;
  error["message"] = message;
  error["timestamp"] = millis();
  
  String errorStr;
  serializeJson(error, errorStr);
  webSocket.sendTXT(num, errorStr);
}

void sendHeartbeat() {
  if (!clientConnected) return;
  
  DynamicJsonDocument heartbeat(300);
  heartbeat["type"] = "heartbeat";
  heartbeat["uptime"] = millis() - bootTime;
  heartbeat["free_heap"] = ESP.getFreeHeap();
  heartbeat["wifi_rssi"] = WiFi.RSSI();
  heartbeat["clients"] = webSocket.connectedClients();
  heartbeat["dmx_updates"] = dmxDataUpdated;
  heartbeat["timestamp"] = millis();
  
  String heartbeatStr;
  serializeJson(heartbeat, heartbeatStr);
  webSocket.broadcastTXT(heartbeatStr);
}

void monitorSystem() {
  static unsigned long lastMonitor = 0;
  
  if (millis() - lastMonitor > 10000) { // Every 10 seconds
    #if DEBUG_MEMORY_USAGE
    Serial.printf("💾 Free heap: %d bytes (min: %d)\n", 
                  ESP.getFreeHeap(), ESP.getMinFreeHeap());
    Serial.printf("📊 Uptime: %lu seconds\n", (millis() - bootTime) / 1000);
    Serial.printf("📡 Clients: %d, WiFi RSSI: %d dBm\n", 
                  webSocket.connectedClients(), WiFi.RSSI());
    #endif
    
    // Check for low memory
    if (ESP.getFreeHeap() < 10000) {
      Serial.println("⚠️ Low memory warning!");
    }
    
    // Update WiFi status
    wifiConnected = (WiFi.status() == WL_CONNECTED);
    
    lastMonitor = millis();
  }
}

void printSystemInfo() {
  Serial.println("\n📋 System Information:");
  Serial.println("Device: " + String(DEVICE_NAME));
  Serial.println("Firmware: " + String(FIRMWARE_VERSION));
  Serial.println("Chip: " + String(ESP.getChipModel()) + " Rev " + String(ESP.getChipRevision()));
  Serial.println("CPU: " + String(ESP.getCpuFreqMHz()) + " MHz");
  Serial.println("Flash: " + String(ESP.getFlashChipSize() / 1024 / 1024) + " MB");
  Serial.println("Free Heap: " + String(ESP.getFreeHeap()) + " bytes");
  Serial.println("DMX Pin: GPIO" + String(DMX_TX_PIN));
  Serial.println("DMX Channels: " + String(DMX_MAX_CHANNELS));
  Serial.println("DMX Rate: " + String(DMX_UPDATE_RATE_FPS) + " FPS");
  Serial.println("WebSocket Port: " + String(WEBSOCKET_PORT));
  Serial.println("MAC Address: " + WiFi.macAddress());
  
  if (wifiConnected) {
    Serial.println("IP Address: " + WiFi.localIP().toString());
    Serial.println("Hostname: " + String(WiFi.getHostname()));
    Serial.println("RSSI: " + String(WiFi.RSSI()) + " dBm");
  }
  
  Serial.println("\n🎭 Ready to receive DMX data from your Angular app!");
  Serial.println("🔗 Connect to: ws://" + WiFi.localIP().toString() + ":" + String(WEBSOCKET_PORT));
  Serial.println("");
}