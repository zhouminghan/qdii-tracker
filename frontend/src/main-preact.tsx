import { render } from 'preact'
import { App } from './preact/app'
import 'sonner/dist/styles.css'
import './styles/index.css'

render(<App />, document.getElementById('app')!)
