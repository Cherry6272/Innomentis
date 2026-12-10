/**
 * INNOMENTIS ROBOTICS STORE — LIVE PRODUCT CATALOGUE
 * 10 Official Educational Robotics, IoT & Electronics Kits
 */

var PRODUCTS_DATA = [
  {
    id: "prod-kit-01",
    sku: "INM-KIT-001",
    name: "Electric Car Model Kit (Beginner)",
    slug: "electric-car-model-kit",
    category: "Beginner",
    price: 799,
    availability: "In Stock",
    image: "images/products/electric-car-kit.svg",
    short_description: "A basic two-wheel-drive electric car that students assemble and power using batteries. Teaches basic circuits and DC motor working.",
    detailed_description: "A basic two-wheel-drive electric car that students assemble and power using batteries. Teaches basic circuits, polarity, switch control, and DC geared motor working through hands-on mechanical assembly.",
    specifications: {
      "Skill Level": "Beginner",
      "Drive System": "2WD BO Geared Motors + Caster Wheel",
      "Power Source": "Battery Holder & Batteries Included",
      "Key Concepts": "Basic Circuits, Switches & DC Motor Mechanics"
    },
    whats_included: [
      "2 BO geared motors",
      "2 wheels",
      "1 caster wheel",
      "Chassis",
      "Battery holder and batteries",
      "Switch and connecting wires",
      "Motor mounts"
    ],
    ideal_for: [
      "First-time builders learning basic circuits",
      "Understanding DC motor rotation & gearing",
      "School science & classroom starter activities"
    ],
    compatibility: "Standalone battery-powered kit — no coding or soldering required.",
    recommended_accessories: ["prod-kit-02", "prod-kit-10"]
  },
  {
    id: "prod-kit-02",
    sku: "INM-KIT-002",
    name: "Solar-Powered Car Kit (Beginner)",
    slug: "solar-powered-car-kit",
    category: "Beginner",
    price: 899,
    availability: "In Stock",
    image: "images/products/solar-car-kit.svg",
    short_description: "A miniature car powered by solar energy. Introduces renewable energy and energy conversion.",
    detailed_description: "A miniature car powered by solar energy. Introduces students to photovoltaic solar panels, renewable energy harvesting, and direct solar-to-mechanical energy conversion.",
    specifications: {
      "Skill Level": "Beginner",
      "Energy Source": "Mini Solar Panel (with optional rechargeable backup)",
      "Drive": "DC Motor with Wheels & Axles",
      "Key Concepts": "Renewable Energy & Energy Conversion"
    },
    whats_included: [
      "Mini solar panel",
      "DC motor",
      "Wheels and axles",
      "Chassis",
      "Motor mount",
      "Connecting wires",
      "Optional rechargeable battery and charging circuit"
    ],
    ideal_for: [
      "Renewable energy & green tech school projects",
      "Outdoor sunlight science experiments",
      "Beginner STEM builders"
    ],
    compatibility: "Operates directly under sunlight or strong indoor halogen lighting.",
    recommended_accessories: ["prod-kit-01", "prod-kit-10"]
  },
  {
    id: "prod-kit-03",
    sku: "INM-KIT-003",
    name: "Line Follower Robot Kit (Intermediate)",
    slug: "line-follower-robot-kit",
    category: "Intermediate",
    price: 1899,
    availability: "In Stock",
    image: "images/products/line-follower-kit.svg",
    short_description: "A programmable robot that follows a predefined path using IR sensors.",
    detailed_description: "A programmable autonomous robot that detects and follows a predefined path using an infrared (IR) sensor array, motor driver, and Arduino/ESP32 microcontroller logic.",
    specifications: {
      "Skill Level": "Intermediate",
      "Controller": "Arduino / ESP32 Compatible",
      "Sensors": "IR Sensor Array",
      "Drive System": "2WD Chassis with 2 BO Motors & Motor Driver"
    },
    whats_included: [
      "2WD chassis",
      "2 BO motors and wheels",
      "IR sensor array",
      "Arduino/ESP32",
      "Motor driver",
      "Battery pack",
      "Jumper wires"
    ],
    ideal_for: [
      "Robotics competitions & line-following tracks",
      "Learning sensor feedback & conditional logic",
      "Arduino/ESP32 motor control practice"
    ],
    compatibility: "Programmable via Arduino IDE or block-coding environments.",
    recommended_accessories: ["prod-kit-04", "prod-kit-05"]
  },
  {
    id: "prod-kit-04",
    sku: "INM-KIT-004",
    name: "Obstacle Avoiding Robot Kit (Intermediate)",
    slug: "obstacle-avoiding-robot-kit",
    category: "Intermediate",
    price: 2199,
    availability: "In Stock",
    image: "images/products/obstacle-avoiding-kit.svg",
    short_description: "An autonomous robot that detects obstacles and changes direction to avoid them.",
    detailed_description: "An autonomous smart robot that scans its surroundings with an ultrasonic distance sensor mounted on a servo motor, enabling real-time obstacle detection and automated steering.",
    specifications: {
      "Skill Level": "Intermediate",
      "Controller": "Arduino / ESP32 Compatible",
      "Sensors & Actuators": "Ultrasonic Sensor + Servo Motor",
      "Drive System": "2WD Chassis, 2 BO Motors & Motor Driver"
    },
    whats_included: [
      "2WD chassis",
      "2 BO motors and wheels",
      "Ultrasonic sensor",
      "Servo motor",
      "Arduino/ESP32",
      "Motor driver",
      "Battery pack",
      "Jumper wires"
    ],
    ideal_for: [
      "Autonomous navigation & radar scanning builds",
      "Learning ultrasonic sensing & servo sweep control",
      "Intermediate STEM robotics workshops"
    ],
    compatibility: "Programmable via Arduino IDE (C/C++) and visual block coding.",
    recommended_accessories: ["prod-kit-03", "prod-kit-05"]
  },
  {
    id: "prod-kit-05",
    sku: "INM-KIT-005",
    name: "Bluetooth-Controlled Robot Car (Intermediate)",
    slug: "bluetooth-controlled-robot-car",
    category: "Intermediate",
    price: 1999,
    availability: "In Stock",
    image: "images/products/bluetooth-car-kit.svg",
    short_description: "A robot car that students can control wirelessly using a smartphone.",
    detailed_description: "A wireless 2WD robot car controlled directly from a smartphone using Bluetooth serial communication via an ESP32 or Bluetooth module and dual-channel motor driver.",
    specifications: {
      "Skill Level": "Intermediate",
      "Wireless": "ESP32 / Bluetooth Module",
      "Control": "Smartphone Wireless App Control",
      "Drive System": "2WD Chassis, 2 BO Motors & Motor Driver"
    },
    whats_included: [
      "2WD chassis",
      "2 BO motors and wheels",
      "ESP32 or Bluetooth module",
      "Motor driver",
      "Battery pack",
      "Connecting wires",
      "Power switch"
    ],
    ideal_for: [
      "Wireless remote-controlled robotics projects",
      "Learning serial Bluetooth communication",
      "School robotics demos & races"
    ],
    compatibility: "Works with standard Android/Bluetooth controller apps and Arduino IDE.",
    recommended_accessories: ["prod-kit-04", "prod-kit-08"]
  },
  {
    id: "prod-kit-06",
    sku: "INM-KIT-006",
    name: "Smart Dustbin Kit (Intermediate)",
    slug: "smart-dustbin-kit",
    category: "Intermediate",
    price: 1599,
    availability: "In Stock",
    image: "images/products/smart-dustbin-kit.svg",
    short_description: "A smart dustbin that automatically opens its lid when someone approaches.",
    detailed_description: "A touchless smart dustbin project that detects approaching hands or people using an ultrasonic sensor and actuates a servo-powered automatic lid mechanism.",
    specifications: {
      "Skill Level": "Intermediate",
      "Controller": "Arduino / ESP32 Compatible",
      "Sensing & Actuation": "Ultrasonic Sensor + Servo Lid Mechanism",
      "Enclosure": "Mini Dustbin Enclosure Included"
    },
    whats_included: [
      "Mini dustbin enclosure",
      "Ultrasonic sensor",
      "Servo motor",
      "Arduino/ESP32",
      "Battery pack",
      "Connecting wires",
      "Automatic lid mechanism"
    ],
    ideal_for: [
      "Smart city & hygiene automation prototypes",
      "Science exhibition working models",
      "Sensor-to-servo automation projects"
    ],
    compatibility: "Programmable via Arduino IDE.",
    recommended_accessories: ["prod-kit-07", "prod-kit-08"]
  },
  {
    id: "prod-kit-07",
    sku: "INM-KIT-007",
    name: "Automatic Plant Watering Kit (Intermediate)",
    slug: "automatic-plant-watering-kit",
    category: "Intermediate",
    price: 1799,
    availability: "In Stock",
    image: "images/products/plant-watering-kit.svg",
    short_description: "A smart watering system that detects dry soil and automatically waters the plant.",
    detailed_description: "An automated agri-tech system that continuously monitors soil moisture levels and activates a mini DC water pump via a pump driver whenever the soil becomes dry.",
    specifications: {
      "Skill Level": "Intermediate",
      "Controller": "Arduino / ESP32 Compatible",
      "Sensor": "Soil Moisture Sensor",
      "Actuation": "Mini DC Water Pump + Pump Driver + Tubing"
    },
    whats_included: [
      "Soil moisture sensor",
      "Mini DC water pump",
      "Pump driver",
      "Arduino/ESP32",
      "Water container and tubing",
      "Plant pot",
      "Power supply",
      "Connecting wires"
    ],
    ideal_for: [
      "Smart agriculture & environmental science fairs",
      "Automated home gardening experiments",
      "Learning analog sensor thresholds & pump relays"
    ],
    compatibility: "Programmable via Arduino IDE.",
    recommended_accessories: ["prod-kit-06", "prod-kit-08"]
  },
  {
    id: "prod-kit-08",
    sku: "INM-KIT-008",
    name: "Smart Home Model Kit (Intermediate)",
    slug: "smart-home-model-kit",
    category: "Intermediate",
    price: 2299,
    availability: "In Stock",
    image: "images/products/smart-home-kit.svg",
    short_description: "A miniature smart home with automated lighting and sensor-controlled doors.",
    detailed_description: "A complete miniature house structure equipped with automated lighting controlled by PIR motion or LDR light sensors, plus a servo-actuated smart door powered by Arduino/ESP32.",
    specifications: {
      "Skill Level": "Intermediate",
      "Controller": "Arduino / ESP32 + Breadboard",
      "Sensors": "PIR Motion Sensor / LDR Light Sensor",
      "Actuation": "Servo Motor Door + Automated LEDs"
    },
    whats_included: [
      "Miniature house structure",
      "LEDs and resistors",
      "PIR sensor or LDR",
      "Servo motor",
      "Arduino/ESP32",
      "Breadboard",
      "Connecting wires",
      "Power supply"
    ],
    ideal_for: [
      "IoT & smart home automation exhibitions",
      "Multi-sensor integration & breadboard prototyping",
      "Middle & high school STEM showcases"
    ],
    compatibility: "Programmable via Arduino IDE.",
    recommended_accessories: ["prod-kit-06", "prod-kit-09"]
  },
  {
    id: "prod-kit-09",
    sku: "INM-KIT-009",
    name: "Mini Arcade Game Console (Intermediate)",
    slug: "mini-arcade-game-console",
    category: "Intermediate",
    price: 2499,
    availability: "In Stock",
    image: "images/products/mini-arcade-console.svg",
    short_description: "A mini gaming console featuring games such as Snake, Pong and Brick Breaker. Introduces students to electronics and programming.",
    detailed_description: "Build and program your own handheld arcade console! Powered by an ESP32 development board, OLED/TFT display, joystick module, push buttons, and rechargeable battery circuit to play classic games like Snake, Pong, and Brick Breaker.",
    specifications: {
      "Skill Level": "Intermediate",
      "Processor": "ESP32 Development Board",
      "Display": "OLED / TFT Display Screen",
      "Power": "Rechargeable Battery + Charging & Power Circuit"
    },
    whats_included: [
      "ESP32 development board",
      "OLED/TFT display",
      "Joystick module",
      "Push buttons",
      "Optional buzzer/speaker",
      "Rechargeable battery",
      "Charging and power management circuit",
      "Enclosure",
      "Connecting wires"
    ],
    ideal_for: [
      "Learning embedded C++ / game loop programming",
      "Hardware UI with displays, joysticks & buttons",
      "Young coders & makers"
    ],
    compatibility: "Supports Arduino IDE and ESP32 graphics libraries.",
    recommended_accessories: ["prod-kit-08", "prod-kit-10"]
  },
  {
    id: "prod-kit-10",
    sku: "INM-KIT-010",
    name: "Electronic Security Alarm Kit (Beginner–Intermediate)",
    slug: "electronic-security-alarm-kit",
    category: "Beginner–Intermediate",
    price: 1199,
    availability: "In Stock",
    image: "images/products/security-alarm-kit.svg",
    short_description: "A security alarm that activates when its detection beam is interrupted.",
    detailed_description: "Build a real tripwire security alarm! Uses an IR break-beam sensor pair or laser and light sensor with a comparator/controller circuit, buzzer, indicator LED, and reset button inside a protective enclosure.",
    specifications: {
      "Skill Level": "Beginner–Intermediate",
      "Detection": "IR Break-Beam Pair or Laser & Light Sensor",
      "Alert Output": "Buzzer + Indicator LED + Reset Button",
      "Circuit": "Controller or Comparator/Timer Circuit"
    },
    whats_included: [
      "IR break-beam sensor pair or laser and light sensor",
      "Buzzer",
      "Indicator LED",
      "Resistors",
      "Controller or comparator/timer circuit",
      "Reset button",
      "Battery pack",
      "Enclosure",
      "Connecting wires"
    ],
    ideal_for: [
      "Learning comparator/timer & optical beam circuits",
      "School physics & electronics exhibitions",
      "Bridging beginner circuits to intermediate electronics"
    ],
    compatibility: "Works standalone with battery pack.",
    recommended_accessories: ["prod-kit-01", "prod-kit-08"]
  }
];
