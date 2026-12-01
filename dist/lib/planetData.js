import fs from 'fs';
import path from 'path';
import { resourcesPath } from './path.js';
const DIR = path.join(resourcesPath, 'data-full');
const IMG_DIR = path.join(resourcesPath, 'img');
const cache = new Map();
export function loadData(name, fallback = null) {
    if (cache.has(name))
        return cache.get(name);
    try {
        const p = path.join(DIR, name + '.json');
        if (!fs.existsSync(p))
            return fallback;
        const val = JSON.parse(fs.readFileSync(p, 'utf8'));
        cache.set(name, val);
        return val;
    }
    catch (err) {
        if (typeof logger !== 'undefined')
            logger.warn(`[Planet-Plugin] 读取数据 ${name} 失败`, err);
        return fallback;
    }
}
let imgManifest = null;
function manifest() {
    if (imgManifest)
        return imgManifest;
    try {
        const p = path.join(resourcesPath, 'img-manifest.json');
        imgManifest = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : {};
    }
    catch {
        imgManifest = {};
    }
    return imgManifest;
}
export function getImg(name) {
    const file = manifest()[name];
    if (!file)
        return null;
    const abs = path.join(IMG_DIR, file);
    if (!fs.existsSync(abs))
        return null;
    return 'file://' + abs.replace(/\\/g, '/');
}
export const getRecipes = () => loadData('recipes')?.items || [];
export const getFlowers = () => loadData('flowers') || { flowers: [], crossbreed: [] };
export const getCrops = () => loadData('crops') || { crops: [] };
export const getNeighbors = () => loadData('neighbors')?.items || [];
export const getCreatures = () => loadData('creatures')?.items || [];
export const getCatalog = () => loadData('catalog') || { items: [], categories: [] };
export const getIngredients = () => loadData('ingredients')?.items || [];
export const getLuciaTree = () => loadData('lucia-tree')?.levels || [];
export const getCardPool = () => loadData('cardpool')?.pools || {};
export const getExchangeCodes = () => loadData('exchange-codes')?.raw || [];
export const getGuides = () => loadData('ref_guides')?.guides || [];
export const getSeasons = () => loadData('ref_seasons')?.seasons || [];
export const getStarsea = () => loadData('ref_starsea') || { maps: [] };
export const getIslandMaps = () => loadData('island-maps')?.regions || [];
//# sourceMappingURL=planetData.js.map