export const THEME_KEY = 'quizgc:theme';

/** Runs in <head> before the first paint, so a saved theme never flashes. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem(${JSON.stringify(THEME_KEY)});if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}`;
