/**
 * Typed manifest mapping active original image paths under /assets/*
 * to their pre-generated responsive AVIF and WebP variants under /assets/optimized/*.
 * All original JPG files remain preserved untouched.
 */
export interface MediaManifestEntry {
  width: number;
  height: number;
  webpSrcSet: string;
  avifSrcSet: string;
}

export const MEDIA_MANIFEST: Record<string, MediaManifestEntry> = {
  '/assets/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0001_4538420b.jpg': {
    width: 1241,
    height: 1754,
    webpSrcSet:
      '/assets/optimized/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0001_4538420b-480w.webp 480w, /assets/optimized/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0001_4538420b-960w.webp 960w, /assets/optimized/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0001_4538420b.webp 1241w',
    avifSrcSet:
      '/assets/optimized/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0001_4538420b-480w.avif 480w, /assets/optimized/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0001_4538420b-960w.avif 960w, /assets/optimized/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0001_4538420b.avif 1241w',
  },
  '/assets/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0003_14b8e232.jpg': {
    width: 1241,
    height: 1754,
    webpSrcSet:
      '/assets/optimized/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0003_14b8e232-480w.webp 480w, /assets/optimized/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0003_14b8e232-960w.webp 960w, /assets/optimized/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0003_14b8e232.webp 1241w',
    avifSrcSet:
      '/assets/optimized/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0003_14b8e232-480w.avif 480w, /assets/optimized/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0003_14b8e232-960w.avif 960w, /assets/optimized/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0003_14b8e232.avif 1241w',
  },
  '/assets/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0005_0ebad368.jpg': {
    width: 1241,
    height: 1754,
    webpSrcSet:
      '/assets/optimized/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0005_0ebad368-480w.webp 480w, /assets/optimized/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0005_0ebad368-960w.webp 960w, /assets/optimized/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0005_0ebad368.webp 1241w',
    avifSrcSet:
      '/assets/optimized/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0005_0ebad368-480w.avif 480w, /assets/optimized/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0005_0ebad368-960w.avif 960w, /assets/optimized/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0005_0ebad368.avif 1241w',
  },
  '/assets/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0006_564fbfc7.jpg': {
    width: 1241,
    height: 1754,
    webpSrcSet:
      '/assets/optimized/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0006_564fbfc7-480w.webp 480w, /assets/optimized/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0006_564fbfc7-960w.webp 960w, /assets/optimized/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0006_564fbfc7.webp 1241w',
    avifSrcSet:
      '/assets/optimized/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0006_564fbfc7-480w.avif 480w, /assets/optimized/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0006_564fbfc7-960w.avif 960w, /assets/optimized/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0006_564fbfc7.avif 1241w',
  },
  '/assets/editorial/amenity_clubhouse.jpg': {
    width: 238,
    height: 270,
    webpSrcSet: '/assets/optimized/editorial/amenity_clubhouse.webp 238w',
    avifSrcSet: '/assets/optimized/editorial/amenity_clubhouse.avif 238w',
  },
  '/assets/editorial/amenity_family.jpg': {
    width: 720,
    height: 510,
    webpSrcSet:
      '/assets/optimized/editorial/amenity_family-480w.webp 480w, /assets/optimized/editorial/amenity_family.webp 720w',
    avifSrcSet:
      '/assets/optimized/editorial/amenity_family-480w.avif 480w, /assets/optimized/editorial/amenity_family.avif 720w',
  },
  '/assets/editorial/amenity_fitness.jpg': {
    width: 238,
    height: 290,
    webpSrcSet: '/assets/optimized/editorial/amenity_fitness.webp 238w',
    avifSrcSet: '/assets/optimized/editorial/amenity_fitness.avif 238w',
  },
  '/assets/editorial/amenity_indoor_games.jpg': {
    width: 236,
    height: 270,
    webpSrcSet: '/assets/optimized/editorial/amenity_indoor_games.webp 236w',
    avifSrcSet: '/assets/optimized/editorial/amenity_indoor_games.avif 236w',
  },
  '/assets/editorial/amenity_kids_play.jpg': {
    width: 238,
    height: 310,
    webpSrcSet: '/assets/optimized/editorial/amenity_kids_play.webp 238w',
    avifSrcSet: '/assets/optimized/editorial/amenity_kids_play.avif 238w',
  },
  '/assets/editorial/connectivity_map.jpg': {
    width: 1241,
    height: 1320,
    webpSrcSet:
      '/assets/optimized/editorial/connectivity_map-480w.webp 480w, /assets/optimized/editorial/connectivity_map-960w.webp 960w, /assets/optimized/editorial/connectivity_map.webp 1241w',
    avifSrcSet:
      '/assets/optimized/editorial/connectivity_map-480w.avif 480w, /assets/optimized/editorial/connectivity_map-960w.avif 960w, /assets/optimized/editorial/connectivity_map.avif 1241w',
  },
  '/assets/editorial/hero_leaves_clean.jpg': {
    width: 1215,
    height: 880,
    webpSrcSet:
      '/assets/optimized/editorial/hero_leaves_clean-480w.webp 480w, /assets/optimized/editorial/hero_leaves_clean-960w.webp 960w, /assets/optimized/editorial/hero_leaves_clean.webp 1215w',
    avifSrcSet:
      '/assets/optimized/editorial/hero_leaves_clean-480w.avif 480w, /assets/optimized/editorial/hero_leaves_clean-960w.avif 960w, /assets/optimized/editorial/hero_leaves_clean.avif 1215w',
  },
  '/assets/editorial/master_plan_ref.jpg': {
    width: 1919,
    height: 1357,
    webpSrcSet:
      '/assets/optimized/editorial/master_plan_ref-480w.webp 480w, /assets/optimized/editorial/master_plan_ref-960w.webp 960w, /assets/optimized/editorial/master_plan_ref.webp 1919w',
    avifSrcSet:
      '/assets/optimized/editorial/master_plan_ref-480w.avif 480w, /assets/optimized/editorial/master_plan_ref-960w.avif 960w, /assets/optimized/editorial/master_plan_ref.avif 1919w',
  },
  '/assets/editorial/watercolor_corner.jpg': {
    width: 450,
    height: 700,
    webpSrcSet: '/assets/optimized/editorial/watercolor_corner.webp 450w',
    avifSrcSet: '/assets/optimized/editorial/watercolor_corner.avif 450w',
  },
  '/assets/editorial/watercolor_trees.jpg': {
    width: 1241,
    height: 720,
    webpSrcSet:
      '/assets/optimized/editorial/watercolor_trees-480w.webp 480w, /assets/optimized/editorial/watercolor_trees-960w.webp 960w, /assets/optimized/editorial/watercolor_trees.webp 1241w',
    avifSrcSet:
      '/assets/optimized/editorial/watercolor_trees-480w.avif 480w, /assets/optimized/editorial/watercolor_trees-960w.avif 960w, /assets/optimized/editorial/watercolor_trees.avif 1241w',
  },
};
