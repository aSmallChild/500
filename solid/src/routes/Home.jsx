export default function Home(props) {
    return (
        <div class="page page-center">
            <h1>{props.notFound ? 404 : 500}</h1>
            <nav class="menu">
                <a href="/new">New</a>
                <a href="/join">Join</a>
            </nav>
        </div>
    );
}
