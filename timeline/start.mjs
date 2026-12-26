import {server} from './server.mjs';
const port=Number(process.env.PORT || 8080);
server.listen(port,process.env.HOST || '127.0.0.1',()=>console.log('Open http://localhost:'+port+'/timeline/'));
