export interface CatalogGroupMeta {
  slug: string;
  name: string;
  tagline: string;
  coverImage: string;
}

export const CATALOG_GROUPS: CatalogGroupMeta[] = [
  {
    slug: "basmati-rice",
    name: "Basmati Rice",
    tagline: "25 kg wholesale sacks across top aged rice mills",
    coverImage: "/products/rice-basmati.jpg",
  },
  {
    slug: "cooking-oil",
    name: "Cooking & Mustard Oil",
    tagline: "15L tins and 1L bottle cases for kirana counters",
    coverImage: "/products/edible-oil.jpg",
  },
  {
    slug: "biscuits",
    name: "Biscuits & Cookies",
    tagline: "Fast-moving glucose, cashew & marie master cartons",
    coverImage: "/products/biscuits-carton.jpg",
  },
  {
    slug: "tea",
    name: "Tea & Chai Packs",
    tagline: "Assam CTC, herbal blends, and leaf tea wholesale cases",
    coverImage: "/products/tea-assam.jpg",
  },
  {
    slug: "spices-masala",
    name: "Spices & Masala",
    tagline: "Blended masalas, turmeric & red chilli counter boxes",
    coverImage: "/products/spices-masala.jpg",
  },
  {
    slug: "atta-dal",
    name: "Chakki Atta & Pulses",
    tagline: "Whole wheat atta bundles, unpolished toor dal & chana",
    coverImage: "/products/atta-dal.jpg",
  },
  {
    slug: "namkeen-snacks",
    name: "Namkeen, Wafers & Instant",
    tagline: "Aloo bhujia, crispy chips & breakfast mix boxes",
    coverImage: "/products/snacks-namkeen.jpg",
  },
  {
    slug: "dairy-ghee",
    name: "Pure Cow Ghee & UHT Milk",
    tagline: "Pure ghee jars and long-life UHT milk cartons",
    coverImage: "/products/dairy-ghee.jpg",
  },
  {
    slug: "cleaning-care",
    name: "Detergent, Soap & Oral Care",
    tagline: "Washing powders, dishwash bars, soaps & toothpaste",
    coverImage: "/products/cleaning-soap.jpg",
  },
];

export function getCatalogGroup(slug: string): CatalogGroupMeta | undefined {
  return CATALOG_GROUPS.find((g) => g.slug === slug);
}
