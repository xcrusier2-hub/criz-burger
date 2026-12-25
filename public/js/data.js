/* =========================================================
   QUEEN BURGER — SITE DATA
   Edit this file to change contact details, prices and items.
   All menu prices are in Ethiopian Birr (ETB).
   ========================================================= */

window.QUEEN_CONFIG = {
  brand: "QUEEN BURGER",
  tagline: "Big Taste. Bigger Experience.",

  /* Official WhatsApp number in international format, digits only.
     This is the official number 0976101058 with Ethiopia country code 251.
     Keep the same value in .env (WHATSAPP_NUMBER) for the order server. */
  whatsappNumber:   0955297777

  /* Official phone numbers. `label` is shown on the page.
     `tel` is used for the clickable tel: link. */
  phones: [
    { label: "095 529 7777", tel: "0955297777" }
],{ label: "095 529 7777", tel: "0955297777" }
],
  

  /* Official contact details. */
  email: "xcrusier91@gmail.com",
  address: "1st Floor of the building where Fresh Corner is located, Signal Area, Addis Ababa, Ethiopia.",
  hours: "Open daily · 11:00 – 23:00",

  /* Currency used for all menu items, cart totals and WhatsApp orders. */
  currency: "ETB"
};

/* Categories used by the menu filter */
window.QUEEN_CATEGORIES = [
  { id: "all", label: "All" },
  { id: "beef", label: "Beef" },
  { id: "chicken", label: "Chicken" },
  { id: "fish", label: "Fish" },
  { id: "pizza", label: "Pizza" },
  { id: "extras", label: "Extras" }
];

/* =========================================================
   QUEEN BURGER MENU — 19 products with their ETB prices.
   Product names and prices come from the QUEEN BURGER menu.
   ========================================================= */
window.QUEEN_MENU = [
  /* ---------- Beef ---------- */
  {
    id: "the-queen-lava-burger",
    name: "The queen lava burger",
    category: "beef",
    price: 2200,
    image: "assets/images/burger-classic.jpg",
    desc: "Organic Beef, Cheese, Mayo & Mustard.",
    badge: "",
    badgeTone: ""
  },
  {
    id: "Majestic-cheese-Burger",
    name: "Majestic cheese Burger",
    category: "beef",
    price: 820,
    image: "assets/images/burger-smash.jpg",
    desc: "Double Organic Beef, Mustard, Double Cheese, Mayo.",
    badge: "",
    badgeTone: ""
  },
  {
    id: "Queen's-spicy-cheese-Burger",
    name: "Queen's spicy cheese Burger",
    category: "beef",
    price: 790,
    image: "assets/images/burger-bacon.jpg",
    desc: "Double Organic Beef, Mustard, Mayo, Double Cheese.",
    badge: "",
    badgeTone: ""
  },
  {
    id: "The-fied-onion-delight",
    name: "The Fied onion delight",
    category: "beef",
    price: 790,
    image: "assets/images/hero.jpg",
    desc: "Double Organic Beef, Mustard & Two Signature Creamy Mayo.",
    badge: "",
    badgeTone: ""
  },
  {
    id: "Crowend-beef-bacon-Cheese-burger",
    name: "Crowend beef bacon Cheese burger",
    category: "beef",
    price: 840,
    image: "assets/images/grill.jpg",
    desc: "Double Organic Beef, Cheese, Mustard, Honey Mustard.",
    badge: "Chili",
    badgeTone: "hot"
  },
  {
    id: "the-queen-smashed-patty-burger",
    name: "the queen smashed patty burger",
    category: "beef",
    price: 770,
    image: "assets/images/burger-signature.jpg",
    desc: "Double Organic Beef, Double Cheese, Double Mustard, Grilled Onion.",
    badge: "Special",
    badgeTone: ""
  },

  /* ---------- chicken ---------- */
  {
    id: "single-chicken-queen-special",
    name: "SINGLE CHICKEN QUEEN SPECIAL",
    category: "chicken",
    price: 1100,
    image: "assets/images/burger-chicken.jpg",
    desc: "Organic Chicken, Cheese, Mayo, Mustard, Grilled Onion.",
    badge: "Special",
    badgeTone: ""
  },
  {
    id: "double-chicken-queen-special",
    name: "DOUBLE CHICKEN QUEEN SPECIAL",
    category: "chicken",
    price: 1300,
    image: "assets/images/combo.jpg",
    desc: "Double Organic Chicken, Double Cheese, Mustard, Grilled Onion.",
    badge: "Special",
    badgeTone: ""
  },
  {
    id: "triple-chicken-queen-special",
    name: "TRIPLE CHICKEN QUEEN SPECIAL",
    category: "chicken",
    price: 1500,
    image: "assets/images/flatlay.jpg",
    desc: "Triple Organic Chicken, Triple Cheese, Mustard, Grilled Onion.",
    badge: "Triple Stack",
    badgeTone: ""
  },
  {
    id: "swiss-chicken-burger",
    name: "SWISS CHICKEN BURGER",
    category: "chicken",
    price: 1050,
    image: "assets/images/burger-veggie.jpg",
    desc: "Organic Chicken, Cheese, Mustard & Honey Mustard.",
    badge: "",
    badgeTone: ""
  },
  {
    id: "queen-style-chicken-chili-burger",
    name: "QUEEN STYLE CHICKEN CHILI BURGER",
    category: "chicken",
    price: 1200,
    image: "assets/images/burger-spicy.jpg",
    desc: "Double Organic Chicken, Cheese, Mustard, Honey Mustard.",
    badge: "Chili",
    badgeTone: "hot"
  },
  {
    id: "chicken-fried-burger",
    name: "CHICKEN FRIED BURGER",
    category: "chicken",
    price: 1000,
    image: "assets/images/chicken-fried.jpg",
    desc: "Crispy Organic Chicken, Mustard & Mayo.",
    badge: "",
    badgeTone: ""
  },

  /* ---------- Fish ---------- */
  {
    id: "double-fish-queen-special",
    name: "DOUBLE FISH QUEEN SPECIAL",
    category: "fish",
    price: 800,
    image: "assets/images/fish-burger.jpg",
    desc: "Double Organic Fish, Mustard & Four Signature Sauces.",
    badge: "Special",
    badgeTone: ""
  },
  {
    id: "queen-style-fish-chili-burger",
    name: "QUEEN STYLE FISH CHILI BURGER",
    category: "fish",
    price: 800,
    image: "assets/images/fish-burger.jpg",
    desc: "Double Organic Fish, Mustard, Honey Mustard & Sweet Chili.",
    badge: "Chili",
    badgeTone: "hot"
  },
  {
    id: "fish-fried-burger",
    name: "FISH FRIED BURGER",
    category: "fish",
    price: 700,
    image: "assets/images/fish-fried.jpg",
    desc: "Crispy Organic Fish, Mustard & Mayo.",
    badge: "",
    badgeTone: ""
  },

  /* ---------- Pizza ---------- */
  {
    id: "margarita-pizza",
    name: "MARGARITA PIZZA",
    category: "pizza",
    price: 700,
    image: "assets/images/pizza-margherita.jpg",
    desc: "Margarita pizza.",
    badge: "",
    badgeTone: ""
  },
  {
    id: "beef-pizza",
    name: "BEEF PIZZA",
    category: "pizza",
    price: 800,
    image: "assets/images/pizza-beef.jpg",
    desc: "Beef pizza.",
    badge: "",
    badgeTone: ""
  },

  /* ---------- Extras ---------- */
  {
    id: "fish-fries",
    name: "FISH FRIES",
    category: "extras",
    price: 800,
    image: "assets/images/fish-fries.jpg",
    desc: "Organic Fish, Four Signature Sauces & Potato Fries.",
    badge: "",
    badgeTone: ""
  },
  {
    id: "mayonnaise",
    name: "Mayonnaise",
    category: "extras",
    price: 100,
    image: "assets/images/mayonnaise.jpg",
    desc: "Mayonnaise.",
    badge: "",
    badgeTone: ""
  }
];

/* =========================================================
   COMBO BOXES
   Each box price is the exact sum of its menu items.
   ========================================================= */
window.QUEEN_OFFERS = [
  {
    id: "offer-chicken-box",
    name: "CHICKEN QUEEN BOX",
    tag: "Combo Box",
    price: 2200,
    image: "assets/images/burger-chicken.jpg",
    desc: "A chicken box for one big appetite. The box price is the exact total of its menu items.",
    includes: [
      "1 × SINGLE CHICKEN QUEEN SPECIAL (ETB 1,100)",
      "1 × CHICKEN FRIED BURGER (ETB 1,000)",
      "1 × Mayonnaise (ETB 100)"
    ],
    badge: "3 Items",
    badgeTone: ""
  },
  {
    id: "offer-double-beef-box",
    name: "DOUBLE BEEF BOX",
    tag: "Combo Box",
    price: 2300,
    image: "assets/images/combo.jpg",
    desc: "Two Double Cheese Burgers with a share of Fish Fries. The box price is the exact total of its menu items.",
    includes: [
      "2 × DOUBLE CHEESE BURGER (ETB 750 each)",
      "1 × FISH FRIES (ETB 800)"
    ],
    badge: "3 Items",
    badgeTone: ""
  },
  {
    id: "offer-triple-chicken-box",
    name: "TRIPLE CHICKEN BOX",
    tag: "Combo Box",
    price: 2400,
    image: "assets/images/grill.jpg",
    desc: "The Triple Chicken Queen Special with Fish Fries and Mayonnaise. The box price is the exact total of its menu items.",
    includes: [
      "1 × TRIPLE CHICKEN QUEEN SPECIAL (ETB 1,500)",
      "1 × FISH FRIES (ETB 800)",
      "1 × Mayonnaise (ETB 100)"
    ],
    badge: "3 Items",
    badgeTone: ""
  },
  {
    id: "offer-family-box",
    name: "FAMILY FEAST BOX",
    tag: "Combo Box",
    price: 4700,
    image: "assets/images/flatlay.jpg",
    desc: "A full table for the family. The box price is the exact total of its menu items.",
    includes: [
      "2 × CHEESE BURGER (ETB 650 each)",
      "2 × DOUBLE BBQ BEEF BURGER (ETB 800 each)",
      "2 × FISH FRIES (ETB 800 each)",
      "2 × Mayonnaise (ETB 100 each)"
    ],
    badge: "8 Items",
    badgeTone: ""
  }
];
