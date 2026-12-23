/* TRAPA shared global business category catalogue. Categories are options, not registered sellers. */
(function(){
  "use strict";
  var groups={
  "Perfume & beauty": [
    "Perfumes & fragrances",
    "Body sprays & mists",
    "Skincare",
    "Makeup & cosmetics",
    "Haircare products",
    "Hair salons & barbers",
    "Nail care & salons",
    "Beauty tools & equipment",
    "Bath & body products",
    "Beauty treatments"
  ],
  "Fashion & accessories": [
    "Men's clothing",
    "Women's clothing",
    "Children's clothing",
    "Shoes & footwear",
    "Bags & handbags",
    "Watches",
    "Jewellery",
    "Sunglasses & eyewear",
    "Sportswear",
    "Fashion accessories"
  ],
  "Electronics & technology": [
    "Mobile phones",
    "Computers & laptops",
    "Tablets",
    "Televisions & audio",
    "Cameras & photography",
    "Gaming products",
    "Phone accessories",
    "Computer accessories",
    "Smart home devices",
    "Electronic components"
  ],
  "Furniture & home goods": [
    "Living room furniture",
    "Bedroom furniture",
    "Office furniture",
    "Kitchen furniture",
    "Home décor",
    "Lighting",
    "Bedding & linen",
    "Kitchenware",
    "Storage & organisation",
    "Home appliances"
  ],
  "Food & drink": [
    "Restaurants & cafés",
    "Bakeries",
    "Catering services",
    "Groceries",
    "Fresh produce",
    "Meat & seafood",
    "Snacks & confectionery",
    "Beverages",
    "Specialty foods",
    "Food wholesalers"
  ],
  "Health & wellness": [
    "Fitness equipment",
    "Gyms & fitness studios",
    "Yoga & pilates",
    "Wellness services",
    "Personal care services",
    "Optical products",
    "Medical equipment",
    "Mobility aids",
    "Healthy foods",
    "Wellness retail"
  ],
  "Automotive & transport": [
    "Cars & vehicles",
    "Motorcycles & scooters",
    "Vehicle parts",
    "Tyres & wheels",
    "Car accessories",
    "Vehicle repair",
    "Vehicle detailing",
    "Car rental",
    "Transport services",
    "Commercial vehicles"
  ],
  "Construction & property": [
    "Building materials",
    "Hardware supplies",
    "Plumbing supplies",
    "Electrical supplies",
    "Painting services",
    "Roofing services",
    "Carpentry",
    "Construction contractors",
    "Property sales",
    "Property rentals"
  ],
  "Home & local services": [
    "Cleaning services",
    "Laundry services",
    "Gardening & landscaping",
    "Pest control",
    "Moving services",
    "Home maintenance",
    "Security services",
    "Interior design",
    "Appliance repair",
    "Waste removal"
  ],
  "Professional services": [
    "Accounting & bookkeeping",
    "Legal services",
    "Business consulting",
    "Marketing agencies",
    "Graphic design",
    "Photography services",
    "Recruitment services",
    "Translation services",
    "Virtual assistance",
    "Insurance services"
  ],
  "Education & training": [
    "Schools & colleges",
    "Online courses",
    "Tutoring",
    "Language lessons",
    "Vocational training",
    "Corporate training",
    "Music lessons",
    "Driving schools",
    "Educational materials",
    "Test preparation"
  ],
  "Travel & hospitality": [
    "Hotels & guest houses",
    "Holiday rentals",
    "Travel agencies",
    "Tour operators",
    "Car hire",
    "Airline services",
    "Event venues",
    "Tourism experiences",
    "Guest services",
    "Travel accessories"
  ],
  "Digital products & services": [
    "Software & applications",
    "Website development",
    "Mobile app development",
    "Cloud services",
    "Digital downloads",
    "E-books & publications",
    "Online subscriptions",
    "IT support",
    "Cybersecurity services",
    "Data services",
    "AI software services",
    "Digital marketing tools",
    "Web hosting",
    "Domain services"
  ],
  "Wholesale & distribution": [
    "General wholesalers",
    "Fashion wholesalers",
    "Beauty wholesalers",
    "Electronics distributors",
    "Food distributors",
    "Building supply wholesalers",
    "Importers",
    "Exporters",
    "Packaging suppliers",
    "Business supply distributors"
  ],
  "Agriculture & pets": [
    "Farm produce",
    "Seeds & seedlings",
    "Farming equipment",
    "Livestock supplies",
    "Animal feed",
    "Agricultural services",
    "Garden plants",
    "Pet food",
    "Pet products",
    "Pet care services"
  ],
  "Events & entertainment": [
    "Event planning",
    "Catering & event hire",
    "Decor & party supplies",
    "Music & performers",
    "Entertainment services",
    "Sports clubs",
    "Arts & crafts",
    "Books & stationery",
    "Toys & games",
    "Hobby supplies"
  ]
};
  var options=[];
  Object.keys(groups).forEach(function(group){
    groups[group].forEach(function(name){options.push({group:group,label:name,value:group+" — "+name});});
  });
  window.TRAPA_CATEGORY_GROUPS=groups;
  window.TRAPA_CATEGORY_OPTIONS=options;
})();
