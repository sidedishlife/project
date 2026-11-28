import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// SINGLE=1 : JS/CSS/스티커를 HTML 한 파일에 넣음 (claude.ai 아티팩트용, 비공개)
// --mode pages : GitHub Pages 공개 웹앱 (dist-pages)
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: process.env.SINGLE ? [viteSingleFile()] : [],
  test: { include: ['src/**/*.test.ts', 'pattern/src/**/*.test.ts'] },
  build: process.env.SINGLE
    ? { outDir: 'dist-single', copyPublicDir: false }
    // 1탄(index.html)과 2탄 패턴 영어(pattern/index.html)를 함께 빌드 → /pattern/ 에서 열림
    : { outDir: mode === 'pages' ? 'dist-pages' : 'dist', rollupOptions: { input: { main: 'index.html', pattern: 'pattern/index.html' } } },
}));
