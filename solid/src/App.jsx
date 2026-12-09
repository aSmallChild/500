import {createRouter} from '@solidjs/router';
import Home from './routes/Home.jsx';
import Join from './routes/Join.jsx';
import Game from './routes/Game.jsx';
import DevCards from './routes/DevCards.jsx';
import SpriteSheet from './components/cards/SpriteSheet.jsx';

// Routes are plain config objects in router 2.x. `/join/:id?` has an optional code.
export const Router = createRouter({
    routes: [
        {path: '/', component: Home},
        {path: '/new', component: () => <Join newGame/>},
        {path: '/join/:id?', component: () => <Join/>},
        {path: '/game/:id', component: Game},
        {path: '/dev/cards', component: DevCards},
        {path: '*notFound', component: () => <Home notFound/>},
    ],
});

export default function App() {
    return (
        <>
            <SpriteSheet/>
            <Router>
                {props => (
                    <main class="app">
                        {props.children}
                    </main>
                )}
            </Router>
        </>
    );
}
