import {createPublishingClient} from '../src/provider.mjs';
try {
 const client=createPublishingClient({baseUrl:process.env.PUBLISHING_BASE_URL,apiKey:process.env.PUBLISHING_API_KEY});
 await client.accounts();
 console.log('Authenticated account-list request passed. No post was created or published.');
} catch(error) {
 console.error('Read-only smoke check failed:',error.name,error.status??'configuration');
 process.exitCode=1;
}
