import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function hashSeedPassword(password: string): Promise<string> {
  const iterations = 25000;
  const salt = new Uint8Array(new ArrayBuffer(16));
  crypto.getRandomValues(salt);
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveBits"]
  );
  const derived = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    key,
    256
  );
  const toHex = (b: Uint8Array) =>
    Array.from(b, (v) => v.toString(16).padStart(2, "0")).join("");
  return `pbkdf2$${iterations}$${toHex(salt)}$${toHex(new Uint8Array(derived))}`;
}

async function main() {
  console.log("Seeding VyaparSetu PostgreSQL database...");

  const existingAdmin = await prisma.profile.findUnique({
    where: { email: "admin@vyaparsetu.in" },
  });
  if (existingAdmin) {
    console.log("Seed data already present; skipping duplicate creation.");
    return;
  }

  const [adminHash, wholesalerHash, shopkeeperHash] = await Promise.all([
    hashSeedPassword("Admin@123"),
    hashSeedPassword("Wholesale@123"),
    hashSeedPassword("Shop@123"),
  ]);

  // 1. Admin Profile
  await prisma.profile.create({
    data: {
      email: "admin@vyaparsetu.in",
      passwordHash: adminHash,
      fullName: "Rajesh Kulkarni",
      phone: "+91 98200 10001",
      role: "ADMIN",
      status: "ACTIVE",
      isVerified: true,
    },
  });

  // 2. Categories
  const categoryDefs = [
    { name: "Grains & Pulses", slug: "grains-pulses", description: "Basmati rice, wheat flour, dals, and staples", imageUrl: "/products/rice-basmati.jpg", sortOrder: 1 },
    { name: "Edible Oils & Ghee", slug: "edible-oils-ghee", description: "Refined oils, mustard oil, and pure ghee tins", imageUrl: "/products/edible-oil.jpg", sortOrder: 2 },
    { name: "Spices & Masala", slug: "spices-masala", description: "Whole spices, blended masalas, and seasonings", imageUrl: "/products/spices-masala.jpg", sortOrder: 3 },
    { name: "Beverages & Tea", slug: "beverages-tea", description: "CTC tea, filter coffee, juices, and health drinks", imageUrl: "/products/tea-assam.jpg", sortOrder: 4 },
    { name: "Snacks & Biscuits", slug: "snacks-biscuits", description: "Namkeen, biscuits, noodles, and rusks", imageUrl: "/products/biscuits-carton.jpg", sortOrder: 5 },
    { name: "Personal Care", slug: "personal-care", description: "Soaps, shampoos, oral care, and skincare", imageUrl: "/products/cleaning-soap.jpg", sortOrder: 6 },
    { name: "Home & Cleaning", slug: "home-cleaning", description: "Detergents, dishwash bars, and floor cleaners", imageUrl: "/products/cleaning-soap.jpg", sortOrder: 7 },
    { name: "Dairy & Instant Foods", slug: "dairy-instant", description: "UHT milk, butter, ready mixes, and vermicelli", imageUrl: "/products/dairy-ghee.jpg", sortOrder: 8 },
  ];

  const categories: Record<string, string> = {};
  for (const cat of categoryDefs) {
    const created = await prisma.productCategory.create({ data: cat });
    categories[cat.slug] = created.id;
  }

  // 3. Wholesalers
  const w1Profile = await prisma.profile.create({
    data: {
      email: "wholesaler1@vyaparsetu.in",
      passwordHash: wholesalerHash,
      fullName: "Ramesh Agarwal",
      phone: "+91 98260 22101",
      role: "WHOLESALER",
      status: "ACTIVE",
      isVerified: true,
      business: {
        create: {
          type: "WHOLESALER",
          businessName: "Mahalaxmi FMCG Distributors",
          slug: "mahalaxmi-fmcg-distributors",
          gstNumber: "23AABCM4521K1Z8",
          licenseNumber: "MP-WHS-2024-118",
          description: "Authorized wholesale distributor for biscuits, beverages, home care, and daily kirana FMCG across Malwa region.",
          address: "Plot 44, Siyaganj Wholesale Mandi",
          locality: "Indore Siyaganj",
          city: "Indore",
          state: "Madhya Pradesh",
          pincode: "452007",
          latitude: 22.7091,
          longitude: 75.8673,
          deliveryRadiusKm: 35,
          serviceablePincodes: ["452001", "452007", "452010", "452016", "462003"],
          phone: "+91 98260 22101",
          email: "orders@mahalaxmifmcg.in",
          verificationStatus: "VERIFIED",
          verifiedAt: new Date(),
          minimumOrderValue: 1500,
        },
      },
    },
    include: { business: true },
  });

  const w2Profile = await prisma.profile.create({
    data: {
      email: "wholesaler2@vyaparsetu.in",
      passwordHash: wholesalerHash,
      fullName: "Maheshwar Choudhary",
      phone: "+91 98290 33202",
      role: "WHOLESALER",
      status: "ACTIVE",
      isVerified: true,
      business: {
        create: {
          type: "WHOLESALER",
          businessName: "Shree Ganesh Grains & Oil Depot",
          slug: "shree-ganesh-grains-oil",
          gstNumber: "08AAECS8841M1Z2",
          licenseNumber: "RJ-MANDI-894",
          description: "Bulk supplier of premium Basmati rice, Chakki Atta, cold-pressed mustard oil, pure ghee, and pulses.",
          address: "Shop 18, Vishwakarma Krishi Mandi",
          locality: "Vishwakarma Industrial Area",
          city: "Jaipur",
          state: "Rajasthan",
          pincode: "302013",
          latitude: 26.9855,
          longitude: 75.7751,
          deliveryRadiusKm: 40,
          serviceablePincodes: ["302003", "302013", "302021", "452001"],
          phone: "+91 98290 33202",
          email: "dispatch@ganeshgrains.in",
          verificationStatus: "VERIFIED",
          verifiedAt: new Date(),
          minimumOrderValue: 2000,
        },
      },
    },
    include: { business: true },
  });

  const w3Profile = await prisma.profile.create({
    data: {
      email: "wholesaler3@vyaparsetu.in",
      passwordHash: wholesalerHash,
      fullName: "Prakash Deshmukh",
      phone: "+91 98220 44303",
      role: "WHOLESALER",
      status: "ACTIVE",
      isVerified: false,
      business: {
        create: {
          type: "WHOLESALER",
          businessName: "Annapurna Beverages & Snacks Co.",
          slug: "annapurna-beverages-snacks",
          gstNumber: "27AAACA9912Q1Z5",
          licenseNumber: "MH-PUNE-312",
          description: "Regional distributor for tea, soft drinks, namkeen cartons, and packaged snacks.",
          address: "Gate 7, Market Yard Gultekdi",
          locality: "Market Yard Gultekdi",
          city: "Pune",
          state: "Maharashtra",
          pincode: "411037",
          latitude: 18.4875,
          longitude: 73.8697,
          deliveryRadiusKm: 50,
          serviceablePincodes: ["411037", "411001", "411004"],
          phone: "+91 98220 44303",
          email: "sales@annapurnadist.in",
          verificationStatus: "PENDING",
          minimumOrderValue: 1000,
        },
      },
    },
    include: { business: true },
  });

  const w1 = w1Profile.business!;
  const w2 = w2Profile.business!;
  const w3 = w3Profile.business!;

  // 4. Shopkeepers (5 realistic kirana stores)
  const shopDefs = [
    {
      email: "shopkeeper1@vyaparsetu.in",
      fullName: "Suresh Sharma",
      phone: "+91 97550 11201",
      businessName: "Sharma Kirana & General Store",
      slug: "sharma-kirana-indore",
      gstNumber: "23AFZPS3120B1Z4",
      address: "12 MG Road, Palasia",
      locality: "Palasia",
      city: "Indore",
      state: "Madhya Pradesh",
      pincode: "452001",
      latitude: 22.7244,
      longitude: 75.8839,
      verified: true,
    },
    {
      email: "shopkeeper2@vyaparsetu.in",
      fullName: "Ketan Patel",
      phone: "+91 97550 11202",
      businessName: "Patel Super Mart",
      slug: "patel-super-mart",
      gstNumber: "23BKPPT4509L1Z1",
      address: "88 Vijay Nagar Square",
      locality: "Vijay Nagar",
      city: "Indore",
      state: "Madhya Pradesh",
      pincode: "452010",
      latitude: 22.7533,
      longitude: 75.8937,
      verified: true,
    },
    {
      email: "shopkeeper3@vyaparsetu.in",
      fullName: "Anil Gupta",
      phone: "+91 98291 55301",
      businessName: "Gupta Provision Store",
      slug: "gupta-provision-jaipur",
      gstNumber: "08AADPG9011H1Z9",
      address: "41 Johari Bazar Main Lane",
      locality: "Johari Bazar",
      city: "Jaipur",
      state: "Rajasthan",
      pincode: "302003",
      latitude: 26.9196,
      longitude: 75.8266,
      verified: true,
    },
    {
      email: "shopkeeper4@vyaparsetu.in",
      fullName: "Deepak Bansal",
      phone: "+91 98291 55302",
      businessName: "Bansal Daily Needs",
      slug: "bansal-daily-needs",
      gstNumber: "",
      address: "19 Vaishali Nagar Sector 4",
      locality: "Vaishali Nagar",
      city: "Jaipur",
      state: "Rajasthan",
      pincode: "302021",
      latitude: 26.9114,
      longitude: 75.744,
      verified: true,
    },
    {
      email: "shopkeeper5@vyaparsetu.in",
      fullName: "Harish Verma",
      phone: "+91 98930 66401",
      businessName: "Verma Kirana Bhandar",
      slug: "verma-kirana-bhopal",
      gstNumber: "",
      address: "7 TT Nagar New Market",
      locality: "TT Nagar",
      city: "Bhopal",
      state: "Madhya Pradesh",
      pincode: "462003",
      latitude: 23.2377,
      longitude: 77.4027,
      verified: false,
    },
  ];

  const shopkeepers = [];
  for (const s of shopDefs) {
    const prof = await prisma.profile.create({
      data: {
        email: s.email,
        passwordHash: shopkeeperHash,
        fullName: s.fullName,
        phone: s.phone,
        role: "SHOPKEEPER",
        status: "ACTIVE",
        isVerified: s.verified,
        business: {
          create: {
            type: "SHOPKEEPER",
            businessName: s.businessName,
            slug: s.slug,
            gstNumber: s.gstNumber || null,
            address: s.address,
            locality: s.locality,
            city: s.city,
            state: s.state,
            pincode: s.pincode,
            latitude: s.latitude,
            longitude: s.longitude,
            phone: s.phone,
            email: s.email,
            verificationStatus: s.verified ? "VERIFIED" : "PENDING",
            verifiedAt: s.verified ? new Date() : null,
          },
        },
      },
      include: { business: true },
    });
    shopkeepers.push({ profile: prof, business: prof.business! });
  }

  const [s1, s2, s3, s4, s5] = shopkeepers;

  // 5. Connections
  await prisma.shopkeeperWholesalerConnection.createMany({
    data: [
      { wholesalerId: w1.id, shopkeeperId: s1.business.id, status: "ACCEPTED", initiatedBy: "SHOPKEEPER", acceptedAt: new Date() },
      { wholesalerId: w2.id, shopkeeperId: s1.business.id, status: "ACCEPTED", initiatedBy: "SHOPKEEPER", acceptedAt: new Date() },
      { wholesalerId: w1.id, shopkeeperId: s2.business.id, status: "ACCEPTED", initiatedBy: "WHOLESALER", acceptedAt: new Date() },
      { wholesalerId: w1.id, shopkeeperId: s3.business.id, status: "ACCEPTED", initiatedBy: "SHOPKEEPER", acceptedAt: new Date() },
      { wholesalerId: w2.id, shopkeeperId: s3.business.id, status: "ACCEPTED", initiatedBy: "SHOPKEEPER", acceptedAt: new Date() },
      { wholesalerId: w2.id, shopkeeperId: s4.business.id, status: "ACCEPTED", initiatedBy: "WHOLESALER", acceptedAt: new Date() },
      { wholesalerId: w1.id, shopkeeperId: s5.business.id, status: "PENDING", initiatedBy: "SHOPKEEPER", notes: "Opening new retail counter in Bhopal, looking for weekly FMCG supply." },
    ],
  });

  // 6. 27 Products across multiple brands & catalog groups
  const w1ProductsData = [
    { sku: "ML-BIS-01", group: "biscuits", cat: "snacks-biscuits", img: "/products/biscuits-carton.jpg", name: "Parle-G Gold Biscuit Master Carton (24 Packs)", brand: "Parle", price: 430, mrp: 480, unit: "carton", moq: 2, stock: 85, newArrival: false, desc: "Fast-moving glucose biscuits master pack for retail counters." },
    { sku: "ML-BIS-02", group: "biscuits", cat: "snacks-biscuits", img: "/products/biscuits-goodday.jpg", name: "Britannia Good Day Cashew Box (12 Packs)", brand: "Britannia", price: 215, mrp: 240, unit: "box", moq: 3, stock: 64, newArrival: false, desc: "Standard counter box of 12 family packs." },
    { sku: "ML-TEA-01", group: "tea", cat: "beverages-tea", img: "/products/tea-assam.jpg", name: "Tata Tea Gold 250g Pack (Case of 20)", brand: "Tata Tea", price: 2480, mrp: 2760, unit: "carton", moq: 1, stock: 34, newArrival: false, desc: "Aromatic Assam tea blends for high-margin retail." },
    { sku: "ML-TEA-02", group: "tea", cat: "beverages-tea", img: "/products/tea-redlabel.jpg", name: "Red Label Natural Care 500g (Pack of 10)", brand: "Brooke Bond", price: 2650, mrp: 2950, unit: "box", moq: 1, stock: 28, newArrival: true, desc: "Immunity herb-infused CTC tea packs." },
    { sku: "ML-CLN-01", group: "cleaning-care", cat: "home-cleaning", img: "/products/cleaning-soap.jpg", name: "Surf Excel Easy Wash 1kg (Bag of 12)", brand: "Surf Excel", price: 1380, mrp: 1560, unit: "bag", moq: 1, stock: 42, newArrival: false, desc: "High-velocity detergent powder wholesale bale." },
    { sku: "ML-CLN-02", group: "cleaning-care", cat: "home-cleaning", img: "/products/cleaning-soap.jpg", name: "Vim Dishwash Bar 200g Value Pack (24 Bars)", brand: "Vim", price: 460, mrp: 528, unit: "box", moq: 2, stock: 9, newArrival: false, desc: "Lemon-scented utensil cleaning bar pack." },
    { sku: "ML-PER-01", group: "cleaning-care", cat: "personal-care", img: "/products/care-lifebuoy.jpg", name: "Lifebuoy Total 10 Soap 125g (Dozen Pack)", brand: "Lifebuoy", price: 384, mrp: 432, unit: "dozen", moq: 2, stock: 70, newArrival: false, desc: "Antibacterial bathing soap 12-unit bundle." },
    { sku: "ML-PER-02", group: "cleaning-care", cat: "personal-care", img: "/products/care-colgate.jpg", name: "Colgate Strong Teeth 200g (Box of 12)", brand: "Colgate", price: 1080, mrp: 1200, unit: "box", moq: 1, stock: 45, newArrival: true, desc: "Calcium boost toothpaste retail display box." },
    { sku: "ML-SNK-03", group: "namkeen-snacks", cat: "snacks-biscuits", img: "/products/snacks-namkeen.jpg", name: "Haldiram Aloo Bhujia 200g (Box of 20)", brand: "Haldiram's", price: 940, mrp: 1100, unit: "box", moq: 1, stock: 50, newArrival: true, desc: "Newly arrived festive stock with fresh batch expiry." },
    { sku: "ML-DRY-01", group: "dairy-ghee", cat: "dairy-instant", img: "/products/dairy-amul.jpg", name: "Amul Taaza Toned Milk 1L (Carton of 12)", brand: "Amul", price: 780, mrp: 840, unit: "carton", moq: 2, stock: 38, newArrival: false, desc: "Long-life Tetra Pak UHT toned milk." },
    { sku: "ML-SPC-01", group: "spices-masala", cat: "spices-masala", img: "/products/spices-masala.jpg", name: "Everest Garam Masala 100g (Box of 20)", brand: "Everest", price: 1440, mrp: 1640, unit: "box", moq: 1, stock: 30, newArrival: false, desc: "Authentic spice blend counter pack." },
  ];

  const w2ProductsData = [
    { sku: "SG-GRN-01", group: "basmati-rice", cat: "grains-pulses", img: "/products/rice-basmati.jpg", name: "India Gate Classic Basmati Rice 25kg Bag", brand: "India Gate", price: 2450, mrp: 2750, unit: "bag", moq: 2, stock: 60, newArrival: false, desc: "Aged extra-long grain basmati rice sack." },
    { sku: "SG-GRN-05", group: "basmati-rice", cat: "grains-pulses", img: "/products/rice-daawat.jpg", name: "Daawat Rozana Gold Basmati Rice 25kg Bag", brand: "Daawat", price: 2180, mrp: 2450, unit: "bag", moq: 2, stock: 45, newArrival: true, desc: "Daily aromatic medium-long grain basmati rice sack." },
    { sku: "SG-GRN-06", group: "basmati-rice", cat: "grains-pulses", img: "/products/rice-kohinoor.jpg", name: "Kohinoor Super Silver Basmati Rice 25kg Bag", brand: "Kohinoor", price: 2320, mrp: 2600, unit: "bag", moq: 2, stock: 38, newArrival: false, desc: "Fluffy aged basmati grains for biryani & retail packs." },
    { sku: "SG-GRN-02", group: "atta-dal", cat: "grains-pulses", img: "/products/atta-dal.jpg", name: "Aashirvaad Shudh Chakki Atta 10kg (Pack of 3)", brand: "Aashirvaad", price: 1290, mrp: 1440, unit: "bundle", moq: 2, stock: 48, newArrival: false, desc: "100% whole wheat chakki atta wholesale bundle." },
    { sku: "SG-GRN-03", group: "atta-dal", cat: "grains-pulses", img: "/products/dal-toor.jpg", name: "Unpolished Toor Dal Premium 30kg Sack", brand: "Shree Ganesh", price: 4350, mrp: 4800, unit: "bag", moq: 1, stock: 24, newArrival: false, desc: "Farm-sorted Maharashtra toor dal." },
    { sku: "SG-GRN-04", group: "atta-dal", cat: "grains-pulses", img: "/products/dal-chana.jpg", name: "Kabuli Chana Bold Grade 25kg Bag", brand: "Shree Ganesh", price: 3200, mrp: 3550, unit: "bag", moq: 1, stock: 8, newArrival: false, desc: "Export-grade white chickpeas for kirana stores." },
    { sku: "SG-OIL-01", group: "cooking-oil", cat: "edible-oils-ghee", img: "/products/edible-oil.jpg", name: "Fortune Sunlite Refined Sunflower Oil 15L Tin", brand: "Fortune", price: 1980, mrp: 2200, unit: "tin", moq: 2, stock: 40, newArrival: false, desc: "Standard 15-litre wholesale cooking oil tin." },
    { sku: "SG-OIL-02", group: "cooking-oil", cat: "edible-oils-ghee", img: "/products/oil-mustard-dhara.jpg", name: "Dhara Kachi Ghani Mustard Oil 1L (Case of 12)", brand: "Dhara", price: 1740, mrp: 1980, unit: "carton", moq: 1, stock: 32, newArrival: true, desc: "Pure cold-pressed mustard oil bottles." },
    { sku: "SG-OIL-04", group: "cooking-oil", cat: "edible-oils-ghee", img: "/products/oil-saffola.jpg", name: "Saffola Gold Blended Oil 1L (Case of 12)", brand: "Saffola", price: 1890, mrp: 2150, unit: "carton", moq: 1, stock: 28, newArrival: false, desc: "Heart-friendly blended edible oil bottles." },
    { sku: "SG-OIL-03", group: "dairy-ghee", cat: "edible-oils-ghee", img: "/products/dairy-ghee.jpg", name: "Gowardhan Pure Cow Ghee 1L (Box of 6)", brand: "Gowardhan", price: 3720, mrp: 4050, unit: "box", moq: 1, stock: 18, newArrival: true, desc: "Rich granular cow ghee jars for retail shelves." },
    { sku: "SG-SPC-01", group: "spices-masala", cat: "spices-masala", img: "/products/spice-mdh.jpg", name: "MDH Deggi Mirch 500g (Box of 10)", brand: "MDH", price: 2150, mrp: 2400, unit: "box", moq: 1, stock: 22, newArrival: false, desc: "Vibrant mild red chilli powder packs." },
    { sku: "SG-DRY-02", group: "namkeen-snacks", cat: "dairy-instant", img: "/products/snacks-mtr.jpg", name: "MTR Rava Idli Mix 500g (Box of 16)", brand: "MTR", price: 1480, mrp: 1680, unit: "box", moq: 1, stock: 26, newArrival: true, desc: "Ready breakfast mix display case." },
  ];

  const w3ProductsData = [
    { sku: "AP-SNK-01", group: "namkeen-snacks", cat: "snacks-biscuits", img: "/products/snacks-balaji.jpg", name: "Balaji Wafers Masala 50g (Master Box of 36)", brand: "Balaji", price: 540, mrp: 720, unit: "box", moq: 2, stock: 75, newArrival: true, desc: "Crispy potato chips retail counter box." },
    { sku: "AP-TEA-01", group: "tea", cat: "beverages-tea", img: "/products/tea-waghbakri.jpg", name: "Wagh Bakri Premium Leaf Tea 1kg (Pack of 10)", brand: "Wagh Bakri", price: 4250, mrp: 4600, unit: "carton", moq: 1, stock: 20, newArrival: false, desc: "Strong Gujarati blend leaf tea wholesale case." },
    { sku: "AP-BIS-01", group: "biscuits", cat: "snacks-biscuits", img: "/products/biscuits-marie.jpg", name: "Sunfeast Marie Light 250g (Case of 24)", brand: "Sunfeast", price: 760, mrp: 864, unit: "carton", moq: 2, stock: 54, newArrival: false, desc: "Daily tea-time biscuit master carton." },
    { sku: "AP-SPC-01", group: "spices-masala", cat: "spices-masala", img: "/products/spice-catch.jpg", name: "Catch Turmeric Haldi Powder 200g (Box of 20)", brand: "Catch", price: 1120, mrp: 1300, unit: "box", moq: 1, stock: 40, newArrival: true, desc: "High-curcumin Salem turmeric powder packs." },
  ];

  const createdProducts: Record<string, { id: string; name: string; price: number; unit: string; wholesalerId: string }> = {};

  const insertCatalogue = async (
    rows: Array<typeof w1ProductsData[number]>,
    wholesalerId: string,
    threshold: number
  ) => {
    for (const p of rows) {
      const prod = await prisma.product.create({
        data: {
          wholesalerId,
          categoryId: categories[p.cat],
          sku: p.sku,
          catalogGroup: p.group,
          name: p.name,
          brand: p.brand,
          description: p.desc,
          imageUrl: p.img,
          sellingPrice: p.price,
          mrp: p.mrp,
          unit: p.unit === "bundle" || p.unit === "tin" ? "box" : p.unit,
          minOrderQty: p.moq,
          isNewArrival: p.newArrival,
          isActive: true,
          inventory: {
            create: {
              wholesalerId,
              quantityAvailable: p.stock,
              lowStockThreshold: threshold,
              isAvailable: true,
              lastRestockedAt: new Date(),
            },
          },
        },
      });
      createdProducts[p.sku] = { id: prod.id, name: prod.name, price: p.price, unit: prod.unit, wholesalerId };
    }
  };

  await insertCatalogue(w1ProductsData, w1.id, 12);
  await insertCatalogue(w2ProductsData, w2.id, 10);
  await insertCatalogue(w3ProductsData, w3.id, 10);

  // 7. Sales Representatives, Shop Assignments, and Visits
  const rep1 = await prisma.salesRepresentative.create({
    data: {
      wholesalerId: w1.id,
      fullName: "Vikram Rathore",
      phone: "+91 98260 77801",
      email: "vikram.r@mahalaxmifmcg.in",
      employeeCode: "REP-IND-01",
      territory: "Indore Central & Palasia",
    },
  });

  const rep2 = await prisma.salesRepresentative.create({
    data: {
      wholesalerId: w2.id,
      fullName: "Manoj Saini",
      phone: "+91 98290 77902",
      email: "manoj.s@ganeshgrains.in",
      employeeCode: "REP-JPR-02",
      territory: "Jaipur Johari Bazar & Vaishali",
    },
  });

  await prisma.shopAssignment.createMany({
    data: [
      { wholesalerId: w1.id, salesRepId: rep1.id, shopkeeperId: s1.business.id, visitDay: "Monday & Thursday", notes: "High-volume biscuit & tea buyer" },
      { wholesalerId: w1.id, salesRepId: rep1.id, shopkeeperId: s2.business.id, visitDay: "Tuesday & Friday", notes: "Prefers morning stock check" },
      { wholesalerId: w2.id, salesRepId: rep2.id, shopkeeperId: s3.business.id, visitDay: "Wednesday", notes: "Checks monthly rice & dal stock" },
      { wholesalerId: w2.id, salesRepId: rep2.id, shopkeeperId: s4.business.id, visitDay: "Saturday", notes: "Mustard oil & atta replenishment" },
    ],
  });

  // 8. Sample Orders + Tracking Events + Khata Accounts
  const o1Total = 430 * 4 + 2480 * 1;
  const o1 = await prisma.order.create({
    data: {
      orderNumber: "VS-261201-A101",
      trackingNumber: "TRK-VS-101901",
      transporterName: "Malwa Express Tempo",
      vehicleNumber: "MP-09-GH-4821",
      driverPhone: "+91 98260 55110",
      estimatedDeliveryDate: new Date(Date.now() - 86400000 * 8),
      deliveryNote: "Delivered at Palasia counter and signed by Suresh Sharma.",
      wholesalerId: w1.id,
      shopkeeperId: s1.business.id,
      salesRepId: rep1.id,
      source: "SALES_REP",
      status: "DELIVERED",
      subtotal: o1Total,
      discountTotal: 0,
      totalAmount: o1Total,
      paymentMethod: "CREDIT",
      paymentStatus: "PARTIAL",
      deliveryAddress: s1.business.address,
      acceptedAt: new Date(Date.now() - 86400000 * 10),
      dispatchedAt: new Date(Date.now() - 86400000 * 9),
      deliveredAt: new Date(Date.now() - 86400000 * 8),
      createdAt: new Date(Date.now() - 86400000 * 10),
      items: {
        create: [
          { productId: createdProducts["ML-BIS-01"].id, productName: createdProducts["ML-BIS-01"].name, unit: "carton", quantity: 4, unitPrice: 430, lineTotal: 1720 },
          { productId: createdProducts["ML-TEA-01"].id, productName: createdProducts["ML-TEA-01"].name, unit: "carton", quantity: 1, unitPrice: 2480, lineTotal: 2480 },
        ],
      },
      trackingEvents: {
        create: [
          { status: "PENDING", title: "Order Collected by Sales Rep", description: "Vikram Rathore logged order at shop.", location: "Indore", createdAt: new Date(Date.now() - 86400000 * 10) },
          { status: "ACCEPTED", title: "Order Accepted & Packed", description: "Stock reserved at Siyaganj warehouse.", location: "Indore", createdAt: new Date(Date.now() - 86400000 * 9.5) },
          { status: "DISPATCHED", title: "Dispatched via Malwa Express Tempo", description: "Vehicle MP-09-GH-4821 left warehouse.", location: "Siyaganj Mandi", createdAt: new Date(Date.now() - 86400000 * 9) },
          { status: "DELIVERED", title: "Delivered to Shopkeeper", description: "Received at 12 MG Road, Palasia.", location: "Palasia, Indore", createdAt: new Date(Date.now() - 86400000 * 8) },
        ],
      },
    },
  });

  const o2Total = 1380 * 2 + 384 * 3;
  const o2 = await prisma.order.create({
    data: {
      orderNumber: "VS-261203-B202",
      trackingNumber: "TRK-VS-202902",
      wholesalerId: w1.id,
      shopkeeperId: s1.business.id,
      source: "CATALOGUE",
      status: "PENDING",
      subtotal: o2Total,
      discountTotal: 0,
      totalAmount: o2Total,
      paymentMethod: "CREDIT",
      paymentStatus: "UNPAID",
      deliveryAddress: s1.business.address,
      notes: "Need morning delivery before 11 AM.",
      items: {
        create: [
          { productId: createdProducts["ML-CLN-01"].id, productName: createdProducts["ML-CLN-01"].name, unit: "bag", quantity: 2, unitPrice: 1380, lineTotal: 2760 },
          { productId: createdProducts["ML-PER-01"].id, productName: createdProducts["ML-PER-01"].name, unit: "dozen", quantity: 3, unitPrice: 384, lineTotal: 1152 },
        ],
      },
      trackingEvents: {
        create: [
          { status: "PENDING", title: "Order Placed by Shopkeeper", description: "Awaiting wholesaler acceptance.", location: "Indore" },
        ],
      },
    },
  });

  const o3Total = 2450 * 3 + 1980 * 2;
  const o3 = await prisma.order.create({
    data: {
      orderNumber: "VS-261202-C303",
      trackingNumber: "TRK-VS-303903",
      transporterName: "Jaipur Mandi Fleet",
      vehicleNumber: "RJ-14-GC-9102",
      driverPhone: "+91 98290 88211",
      estimatedDeliveryDate: new Date(Date.now() + 86400000),
      deliveryNote: "Out for delivery to Johari Bazar route.",
      wholesalerId: w2.id,
      shopkeeperId: s3.business.id,
      salesRepId: rep2.id,
      source: "CATALOGUE",
      status: "DISPATCHED",
      subtotal: o3Total,
      discountTotal: 0,
      totalAmount: o3Total,
      paymentMethod: "UPI",
      paymentStatus: "PAID",
      deliveryAddress: s3.business.address,
      acceptedAt: new Date(Date.now() - 86400000 * 3),
      dispatchedAt: new Date(Date.now() - 86400000 * 1),
      createdAt: new Date(Date.now() - 86400000 * 4),
      items: {
        create: [
          { productId: createdProducts["SG-GRN-01"].id, productName: createdProducts["SG-GRN-01"].name, unit: "bag", quantity: 3, unitPrice: 2450, lineTotal: 7350 },
          { productId: createdProducts["SG-OIL-01"].id, productName: createdProducts["SG-OIL-01"].name, unit: "box", quantity: 2, unitPrice: 1980, lineTotal: 3960 },
        ],
      },
      trackingEvents: {
        create: [
          { status: "PENDING", title: "Order Placed by Shopkeeper", description: "Submitted via catalogue.", location: "Jaipur", createdAt: new Date(Date.now() - 86400000 * 4) },
          { status: "ACCEPTED", title: "Accepted by Shree Ganesh Grains", description: "Confirmed UPI payment and lot.", location: "Vishwakarma Mandi", createdAt: new Date(Date.now() - 86400000 * 3) },
          { status: "DISPATCHED", title: "Dispatched via Jaipur Mandi Fleet", description: "Vehicle RJ-14-GC-9102 en route to Johari Bazar.", location: "Jaipur City Hub", createdAt: new Date(Date.now() - 86400000 * 1) },
        ],
      },
    },
  });

  const o4Total = 215 * 6 + 780 * 3;
  const o4 = await prisma.order.create({
    data: {
      orderNumber: "VS-261118-D404",
      trackingNumber: "TRK-VS-404904",
      wholesalerId: w1.id,
      shopkeeperId: s2.business.id,
      source: "CATALOGUE",
      status: "ACCEPTED",
      subtotal: o4Total,
      discountTotal: 0,
      totalAmount: o4Total,
      paymentMethod: "CREDIT",
      paymentStatus: "UNPAID",
      deliveryAddress: s2.business.address,
      acceptedAt: new Date(Date.now() - 86400000 * 15),
      createdAt: new Date(Date.now() - 86400000 * 16),
      items: {
        create: [
          { productId: createdProducts["ML-BIS-02"].id, productName: createdProducts["ML-BIS-02"].name, unit: "box", quantity: 6, unitPrice: 215, lineTotal: 1290 },
          { productId: createdProducts["ML-DRY-01"].id, productName: createdProducts["ML-DRY-01"].name, unit: "carton", quantity: 3, unitPrice: 780, lineTotal: 2340 },
        ],
      },
      trackingEvents: {
        create: [
          { status: "PENDING", title: "Order Placed by Shopkeeper", location: "Indore", createdAt: new Date(Date.now() - 86400000 * 16) },
          { status: "ACCEPTED", title: "Accepted by Mahalaxmi FMCG", description: "Scheduled for Vijay Nagar route.", location: "Indore", createdAt: new Date(Date.now() - 86400000 * 15) },
        ],
      },
    },
  });

  await prisma.shopVisit.createMany({
    data: [
      {
        wholesalerId: w1.id,
        salesRepId: rep1.id,
        shopkeeperId: s1.business.id,
        visitDate: new Date(Date.now() - 86400000 * 10),
        status: "COMPLETED",
        purpose: "Monthly stock audit & order collection",
        notes: "Shopkeeper asked for Haldiram festive snacks pricing next week.",
        collectedOrderId: o1.id,
        followUpDate: new Date(Date.now() + 86400000 * 2),
      },
      {
        wholesalerId: w2.id,
        salesRepId: rep2.id,
        shopkeeperId: s3.business.id,
        visitDate: new Date(Date.now() - 86400000 * 4),
        status: "FOLLOW_UP_NEEDED",
        purpose: "Introduce Gowardhan Ghee promo & check oil stock",
        notes: "Interested in 10 cartons if discount applies.",
        followUpDate: new Date(Date.now() + 86400000 * 3),
      },
    ],
  });

  // Khata accounts
  const khata1 = await prisma.khataAccount.create({
    data: {
      wholesalerId: w1.id,
      shopkeeperId: s1.business.id,
      totalBilled: o1Total,
      totalPaid: 2500,
      outstandingBalance: o1Total - 2500,
      lastTransactionAt: new Date(Date.now() - 86400000 * 5),
      transactions: {
        create: [
          {
            orderId: o1.id,
            type: "DEBIT",
            amount: o1Total,
            paymentMode: "CREDIT",
            description: `Order ${o1.orderNumber} billed`,
            recordedByProfileId: w1Profile.id,
            createdAt: new Date(Date.now() - 86400000 * 10),
          },
          {
            orderId: o1.id,
            type: "CREDIT",
            amount: 2500,
            paymentMode: "UPI",
            referenceNo: "UPI-409182311",
            description: "Part payment via UPI QR",
            recordedByProfileId: w1Profile.id,
            createdAt: new Date(Date.now() - 86400000 * 5),
          },
        ],
      },
    },
  });

  await prisma.khataAccount.create({
    data: {
      wholesalerId: w1.id,
      shopkeeperId: s2.business.id,
      totalBilled: o4Total,
      totalPaid: 0,
      outstandingBalance: o4Total,
      lastTransactionAt: new Date(Date.now() - 86400000 * 15),
      transactions: {
        create: [
          {
            orderId: o4.id,
            type: "DEBIT",
            amount: o4Total,
            paymentMode: "CREDIT",
            description: `Order ${o4.orderNumber} billed`,
            recordedByProfileId: w1Profile.id,
          },
        ],
      },
    },
  });

  await prisma.khataAccount.create({
    data: {
      wholesalerId: w2.id,
      shopkeeperId: s3.business.id,
      totalBilled: o3Total,
      totalPaid: o3Total,
      outstandingBalance: 0,
      lastTransactionAt: new Date(Date.now() - 86400000 * 3),
      transactions: {
        create: [
          {
            orderId: o3.id,
            type: "DEBIT",
            amount: o3Total,
            paymentMode: "UPI",
            description: `Order ${o3.orderNumber} billed`,
            recordedByProfileId: w2Profile.id,
          },
          {
            orderId: o3.id,
            type: "CREDIT",
            amount: o3Total,
            paymentMode: "UPI",
            referenceNo: "UPI-99881234",
            description: "Full UPI settlement against invoice",
            recordedByProfileId: w2Profile.id,
          },
        ],
      },
    },
  });

  // 9. Promotional Offers & New Arrival Announcements
  const nextMonth = new Date(Date.now() + 86400000 * 25);
  await prisma.productOffer.create({
    data: {
      wholesalerId: w1.id,
      productId: createdProducts["ML-SNK-03"].id,
      title: "Festive Stock Launch: 12% Off Haldiram Aloo Bhujia Box",
      description: "Fresh batch arrived today! Special wholesale launch rate valid on minimum 2 boxes.",
      offerType: "NEW_ARRIVAL",
      originalPrice: 940,
      offerPrice: 827,
      discountPercent: 12,
      minQuantity: 2,
      validUntil: nextMonth,
      targetAllConnected: false,
      recipients: {
        create: [
          { shopkeeperId: s1.business.id, responseStatus: "PENDING" },
          { shopkeeperId: s2.business.id, responseStatus: "PENDING" },
          { shopkeeperId: s3.business.id, responseStatus: "PENDING" },
        ],
      },
    },
  });

  await prisma.productOffer.create({
    data: {
      wholesalerId: w2.id,
      productId: createdProducts["SG-OIL-03"].id,
      title: "Bulk Deal: Gowardhan Pure Cow Ghee 1L (Box of 6)",
      description: "Extra ₹220 off per box for connected kirana partners this month.",
      offerType: "BULK_DEAL",
      originalPrice: 3720,
      offerPrice: 3500,
      discountPercent: 5.9,
      minQuantity: 2,
      validUntil: nextMonth,
      targetAllConnected: true,
      recipients: {
        create: [
          { shopkeeperId: s1.business.id, responseStatus: "PENDING" },
          { shopkeeperId: s3.business.id, responseStatus: "PENDING" },
          { shopkeeperId: s4.business.id, responseStatus: "PENDING" },
        ],
      },
    },
  });

  // 10. Restock Requests
  await prisma.restockRequest.createMany({
    data: [
      {
        requestNumber: "RR-261204-R101",
        wholesalerId: w1.id,
        shopkeeperId: s1.business.id,
        productId: createdProducts["ML-CLN-02"].id,
        unit: "box",
        requestedQty: 15,
        notes: "Running low before weekend rush. Please confirm stock and best rate.",
        status: "PENDING",
      },
      {
        requestNumber: "RR-261203-R102",
        wholesalerId: w2.id,
        shopkeeperId: s1.business.id,
        customProductName: "Organic Jaggery Powder 1kg (Box of 12)",
        customDescription: "Looking for branded organic jaggery pouches for health-conscious customers.",
        unit: "box",
        requestedQty: 5,
        notes: "Not listed in current catalogue — can you arrange?",
        status: "QUOTED",
        availableQty: 5,
        quotedUnitPrice: 1140,
        wholesalerResponse: "Stock arranged from Pune mill. Available for dispatch tomorrow at ₹1,140/box.",
        respondedAt: new Date(Date.now() - 86400000),
      },
    ],
  });

  // 11. Notifications
  await prisma.notification.createMany({
    data: [
      {
        recipientProfileId: w1Profile.id,
        type: "ORDER_NEW",
        title: `New Order ${o2.orderNumber}`,
        message: `${s1.business.businessName} placed a new order worth ₹${o2Total.toFixed(2)}.`,
        linkUrl: "/wholesaler/orders",
      },
      {
        recipientProfileId: w1Profile.id,
        type: "RESTOCK_REQUEST",
        title: "Restock Request RR-261204-R101",
        message: `${s1.business.businessName} requested 15 boxes of Vim Dishwash Bar 200g.`,
        linkUrl: "/wholesaler/restock-requests",
      },
      {
        recipientProfileId: s1.profile.id,
        type: "OFFER",
        title: "New Offer: Haldiram Aloo Bhujia Box",
        message: `${w1.businessName} sent you a 12% launch discount offer on Haldiram Aloo Bhujia.`,
        linkUrl: "/shopkeeper/offers",
      },
      {
        recipientProfileId: s1.profile.id,
        type: "RESTOCK_RESPONSE",
        title: "Restock Quote Ready: RR-261203-R102",
        message: `${w2.businessName} quoted ₹1,140/box for Organic Jaggery Powder. Confirm to order.`,
        linkUrl: "/shopkeeper/restock-requests",
      },
      {
        recipientProfileId: s1.profile.id,
        type: "SYSTEM",
        title: `Khata Balance Updated (${khata1.id.slice(0, 6)})`,
        message: `${w1.businessName} recorded ₹2,500.00 UPI payment against ${o1.orderNumber}.`,
        linkUrl: "/shopkeeper/history",
      },
    ],
  });

  // 12. Sample Complaint / Report for Admin
  await prisma.complaint.create({
    data: {
      reporterProfileId: s3.profile.id,
      reportedBusinessId: w3.id,
      subject: "Pending verification check on regional snacks supplier",
      description: "Requested catalogue access from Annapurna Beverages & Snacks Co.; checking if their GST registration is verified.",
      category: "VERIFICATION",
      status: "OPEN",
    },
  });

  console.log("VyaparSetu seed completed successfully.");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
