import { STARTER_LESSONS, STARTER_QUESTIONS, type StarterLesson, type StarterQuestion } from "./academy-starter.js";

/**
 * Shorter lessons that complete the set of 16 AWS services on the learning site. Same rules as
 * the starter pack: original writing, invented names, no real account data, added as drafts.
 */
type Cert = "clf" | "saa" | "dva" | "soa";
const TITLES = ["What it is and when to use it", "The parts you need to know", "How it works, step by step", "Try it yourself", "Security", "Cost and scaling", "What breaks in production", "Remember this for the exam"] as const;
export const SERVICE_LESSON_SECTIONS = TITLES.length;

function lesson(slug: string, title: string, service: string, level: StarterLesson["level"], order: number, certifications: Cert[], summary: string, bodies: string[]): StarterLesson {
  return { slug, title, domain: service === "Bedrock" ? "ai" : "aws", service, level, order, certifications, summary, sections: bodies.map((body, i) => ({ title: TITLES[i]!, body: body.trim() })) };
}

export const SERVICE_LESSONS: StarterLesson[] = [
lesson("aws-lambda", "AWS Lambda", "Lambda", "beginner", 40, ["clf", "saa", "dva", "soa"], "Run code when something happens, without managing a server. Events, concurrency, cold starts and the limits that catch people out.", [`
Lambda runs your code in response to an event: a file lands in S3, a request reaches API Gateway, a message arrives in SQS. You upload a function, and AWS starts it, scales it and stops it.

Use it for short, event-driven work with uneven traffic. Choose containers or EC2 instead when a job runs longer than **15 minutes**, needs a GPU, or runs flat out all day.`, `
- **Function**: your code plus settings such as memory and timeout.
- **Trigger**: what starts it, for example S3, SQS, EventBridge or API Gateway.
- **Execution role**: the IAM role that decides what the function may touch.
- **Execution environment**: the small isolated sandbox your code runs in.
- **Concurrency**: how many copies are running at the same moment.
- **Layer**: shared libraries that several functions can use.`, `
1. An event arrives and Lambda looks for an idle environment.
2. If there is none, it creates one: downloads the code, starts the runtime and runs your setup code. This delay is the **cold start**.
3. Your handler runs with the event as its input.
4. The environment is kept for a while and reused, so the next call is a fast **warm start**.
5. If ten events arrive together, up to ten environments run side by side.

Because environments are reused, create database clients and SDK clients **outside** the handler. They are then shared by later calls.`, `
1. Create a function with the Python runtime and paste this:

\`\`\`
import json

def handler(event, context):
    name = (event.get("queryStringParameters") or {}).get("name", "cloud")
    return {"statusCode": 200, "body": json.dumps({"hello": name})}
\`\`\`

2. Set the handler name to match your file and function, then run a test event.
3. Open the **Monitor** tab, follow the link to CloudWatch Logs and find the \`REPORT\` line. It shows duration, billed duration and the memory actually used.
4. Delete the function when you finish.`, `
- Give each function its own role with only the actions it needs. Never share one wide role.
- Keep passwords in Secrets Manager or Parameter Store, not in plain environment variables.
- A **resource-based policy** controls who may invoke the function; the **execution role** controls what it can do. They are separate.
- Put a function in a VPC only when it must reach private resources. It then needs a NAT gateway or VPC endpoints to reach anything outside.`, `
You pay per request and per millisecond, multiplied by the memory you set. CPU grows with memory, so more memory can finish sooner and sometimes cost the same or less. Measure it.

- **Reserved concurrency** guarantees and also caps a function's share.
- **Provisioned concurrency** keeps environments warm for steady low latency, at an extra cost.
- The default account limit is **1,000 concurrent executions per Region**, and it can be raised.`, `
- **Throttling (429)**: one busy function uses the whole account limit and starves the others. Set reserved concurrency.
- **Timeouts**: the function waits on a slow database. Set the client timeout shorter than the function timeout.
- **Too many database connections**: every environment opens its own. Use RDS Proxy.
- **Duplicate work**: async and queue events can be delivered more than once. Make the handler idempotent.
- **Lost events**: failed async calls vanish after retries unless you add a dead-letter queue or an on-failure destination.`, `
- Maximum run time is 15 minutes; memory goes from 128 MB to 10,240 MB.
- "Run code without managing servers, pay only when it runs" means Lambda.
- Permission denied when reading S3: check the **execution role**.
- Cold starts must go away: **provisioned concurrency**.
- Too many connections to RDS: **RDS Proxy**.`]),
lesson("amazon-s3", "Amazon S3", "S3", "beginner", 50, ["clf", "saa", "dva", "soa"], "Object storage for files, backups, logs and websites. Storage classes, versioning, access control and the settings that stop data leaks.", [`
S3 stores files, called **objects**, in containers called **buckets**. It grows without planning and is designed for 99.999999999% (eleven nines) durability.

Use it for backups, logs, images, static websites and data lakes. It is not a disk: you cannot install an operating system on it or edit a few bytes in the middle of a file. Use EBS for a server disk and EFS for a shared file system.`, `
- **Bucket**: holds objects. It lives in one Region.
- **Key**: the full name of an object, such as \`logs/2026/app.gz\`. Folders are only a display of the key.
- **Storage class**: how the object is stored and priced.
- **Versioning**: keeps older copies when an object is overwritten or deleted.
- **Lifecycle rule**: moves or deletes objects by age.
- **Presigned URL**: a temporary link to one private object.`, `
1. You send a PUT request with a bucket, a key and the data.
2. S3 checks your permissions.
3. For most storage classes it stores copies across at least three Availability Zones, then replies with success.
4. A GET straight after returns the new object. S3 gives **strong read-after-write consistency**.
5. With versioning on, an overwrite adds a new version, and a delete adds a **delete marker** instead of erasing data.`, `
1. Create a bucket and leave **Block Public Access** switched on.
2. Turn on versioning.
3. Upload a file, change it and upload it again:

\`\`\`
aws s3 cp notes.txt s3://example-learning-bucket/notes.txt
aws s3api list-object-versions --bucket example-learning-bucket
\`\`\`

4. Delete the file, look at the delete marker, then remove the marker to get the file back.
5. Create a link that lasts five minutes: \`aws s3 presign s3://example-learning-bucket/notes.txt --expires-in 300\``, `
- Keep **Block Public Access** on for the account. Serve public sites through CloudFront with origin access control.
- New objects are encrypted with S3-managed keys by default. Use a KMS key when you need control and an audit trail of key use.
- Prefer IAM and bucket policies; ACLs are off for new buckets and should normally stay off.
- Require HTTPS with a policy that denies requests where \`aws:SecureTransport\` is false.
- Use **Object Lock** when records must not be changed or deleted for a set time.`, `
- **Standard**: used often.
- **Intelligent-Tiering**: use when you don't know the access pattern.
- **Standard-IA** and **One Zone-IA**: rarely read, but needed quickly. You pay to retrieve.
- **Glacier** classes: archives, from milliseconds to hours to retrieve.

S3 scales by itself: at least 3,500 writes and 5,500 reads per second for each prefix. Use multipart upload for large files. Add a lifecycle rule for old versions and unfinished multipart uploads, because both quietly cost money.`, `
- **403 Access Denied**: check the IAM policy, bucket policy, Block Public Access and the KMS key policy. All must allow it.
- **Surprise bill**: versioning is on but old versions never expire.
- **Data deleted by mistake**: without versioning it is gone.
- **Slow uploads from far away**: use Transfer Acceleration or multipart upload.
- **A loop**: a Lambda function writes to the same bucket and prefix that triggers it. Use a separate output prefix or bucket.`, `
- Unknown or changing access pattern: **Intelligent-Tiering**.
- Protect against accidental deletes: **versioning**, plus MFA delete for extra care.
- Temporary access to a private file: **presigned URL**.
- Private access from a VPC with no internet: **gateway endpoint** for S3, which has no hourly charge.
- Copy to another Region automatically: **Cross-Region Replication**, which needs versioning on both sides.`]),
lesson("amazon-rds", "Amazon RDS", "RDS", "intermediate", 60, ["clf", "saa", "dva", "soa"], "Managed relational databases. Multi-AZ and read replicas are not the same thing: learn which one solves which problem.", [`
RDS runs a relational database for you: MySQL, PostgreSQL, MariaDB, Oracle, SQL Server, Db2 and Amazon Aurora. AWS handles the server, backups, patching and failover. You handle the schema, the queries and the access.

Use it when data has relationships and you need SQL and transactions. Choose DynamoDB for simple key lookups at very large scale.`, `
- **DB instance**: the managed server that runs the engine.
- **Endpoint**: the DNS name your application connects to.
- **Multi-AZ**: a standby copy in another zone, for availability.
- **Read replica**: a readable copy, for read traffic.
- **Parameter group**: engine settings.
- **DB subnet group**: the private subnets the database may use.
- **RDS Proxy**: a shared pool of connections.`, `
1. The application opens a connection to the endpoint name, never to an IP address.
2. Writes go to the primary instance.
3. With Multi-AZ, each write is copied **synchronously** to the standby before it is confirmed.
4. If the primary fails, RDS promotes the standby and points the same DNS name at it, usually within one or two minutes.
5. Read replicas are copied **asynchronously**, so they can be slightly behind.`, `
1. Create a small PostgreSQL instance in private subnets with **Public access: No**.
2. Allow port 5432 only from the application's security group.
3. Connect from an instance in the VPC:

\`\`\`
psql "host=example-db.abc123.ap-south-1.rds.amazonaws.com user=app dbname=shop sslmode=require"
\`\`\`

4. Take a snapshot and restore it. Notice that a restore always creates a **new** instance with a new endpoint.
5. Delete both instances and the snapshot.`, `
- Private subnets only, with no public access.
- Encrypt when you create it. To encrypt an existing database, copy its snapshot with encryption and restore from the copy.
- Keep the password in Secrets Manager with rotation, or use IAM database authentication.
- Require TLS from every client.
- Turn on deletion protection for production.`, `
- Scale **up** with a bigger instance class; this causes a short interruption.
- Scale **reads** with read replicas.
- Storage autoscaling grows the disk before it fills. Storage cannot be shrunk.
- Reserved Instances reduce the price of databases that run all year.
- A stopped instance starts again by itself after seven days, so do not treat stopping as deleting.`, `
- **Too many connections**: too many clients or no pooling. Use RDS Proxy.
- **Storage full**: the database stops accepting writes. Alarm on \`FreeStorageSpace\` and use autoscaling.
- **Slow queries**: find them in Database Insights or the slow query log, then add an index.
- **App still down after failover**: it cached the old IP address. Respect DNS TTL and reconnect.
- **Old data on the page**: it was read from a replica that is behind. Check \`ReplicaLag\`.`, `
- High availability means **Multi-AZ**. Faster reads means **read replicas**.
- The standby in a Multi-AZ *instance* deployment cannot serve reads. A Multi-AZ *cluster* has two readable standbys.
- Automated backups are kept for up to **35 days** and allow point-in-time restore.
- Manual snapshots stay until you delete them.
- Needs operating system access: use EC2 or RDS Custom.`]),
lesson("amazon-dynamodb", "Amazon DynamoDB", "DynamoDB", "intermediate", 70, ["clf", "saa", "dva"], "A serverless key-value database that stays fast at any size, if you choose the right key.", [`
DynamoDB is a serverless NoSQL database. You read and write items by key and get single-digit millisecond responses whether the table has a thousand items or billions.

Use it for shopping carts, sessions, game scores, device data and other lookups by key. It is a poor fit for ad-hoc reports and joins; use a relational database or Athena there.`, `
- **Table**, **item** and **attribute**: like a table, row and column, but each item can have different attributes.
- **Partition key**: decides where an item is stored.
- **Sort key**: orders items that share a partition key.
- **GSI**: a second index with a different key.
- **Streams**: an ordered feed of changes.
- **TTL**: deletes items after a time you set.
- **DAX**: an in-memory cache for microsecond reads.`, `
1. You write an item with a partition key such as \`customerId\`.
2. DynamoDB hashes the key to choose a partition.
3. The item is stored in three Availability Zones.
4. A **Query** goes straight to one partition and reads only matching items.
5. A **Scan** reads the whole table and discards what it doesn't need. It is slow and costly.

Design from your questions first. List every lookup the application needs, then pick keys so each one is a Query.`, `
1. Create a table \`orders\` with partition key \`customerId\` and sort key \`orderDate\`, in on-demand mode.
2. Add some items, then ask for one customer's orders in December:

\`\`\`
aws dynamodb query --table-name orders \\
  --key-condition-expression "customerId = :c AND begins_with(orderDate, :m)" \\
  --expression-attribute-values '{":c":{"S":"c-100"},":m":{"S":"2026-12"}}' \\
  --return-consumed-capacity TOTAL
\`\`\`

3. Run a Scan with the same goal and compare the consumed capacity.
4. Delete the table.`, `
- Encryption at rest is always on.
- IAM can restrict access to single items by partition key with \`dynamodb:LeadingKeys\`, so users see only their own data.
- Use a gateway VPC endpoint so private subnets reach DynamoDB without a NAT gateway.
- Turn on **point-in-time recovery** for important tables. It restores to any second in the last 35 days by default.`, `
- **On-demand**: pay per request. Good for new or unpredictable traffic.
- **Provisioned** with auto scaling: cheaper for steady traffic.
- One read unit is one strongly consistent read per second of up to 4 KB, or two eventually consistent reads.
- One write unit is one write per second of up to 1 KB.
- **Global tables** give several Regions a local, writable copy.`, `
- **Hot partition**: a key such as today's date sends all traffic to one place. Choose a key with many different values.
- **ProvisionedThroughputExceededException**: retry with backoff, check for a hot key, then raise capacity or move to on-demand.
- **Scans in code**: fine in testing, expensive in production.
- **Lost updates**: two writers overwrite each other. Use a condition expression with a version number.
- **Item too large**: the limit is 400 KB. Put the file in S3 and store its key.`, `
- Serverless, key-value, single-digit milliseconds: **DynamoDB**.
- Microsecond reads: **DAX**.
- React to changes in a table: **Streams** with Lambda.
- Different lookup key: **GSI**. Same partition key but a different sort order: **LSI**, which must be made with the table.
- Expire sessions automatically at no write cost: **TTL**.`]),
lesson("amazon-vpc", "Amazon VPC", "VPC", "beginner", 45, ["clf", "saa", "soa"], "Your private network on AWS. Subnets, route tables, gateways and firewalls, and a method for finding why something can't connect.", [`
A Virtual Private Cloud (VPC) is your own private network inside AWS. You pick the address range, split it into subnets and decide what can reach the internet.

Nearly everything with a network address lives in one: EC2, RDS, load balancers, containers. When something "can't connect", the answer is usually here.`, `
- **CIDR block**: the address range, such as \`10.0.0.0/16\`.
- **Subnet**: a slice of that range in one Availability Zone.
- **Route table**: where traffic goes next.
- **Internet gateway**: the door between the VPC and the internet.
- **NAT gateway**: lets private servers call out, but nobody can call in.
- **Security group**: a stateful firewall on the resource.
- **Network ACL**: a stateless firewall on the subnet.
- **VPC endpoint**: a private path to AWS services.`, `
A subnet is **public** only because its route table sends \`0.0.0.0/0\` to an internet gateway. There is no other difference.

1. A visitor's request enters through the internet gateway.
2. It reaches a load balancer in a public subnet.
3. The load balancer calls a server in a private subnet, using the built-in local route.
4. The security group on the server allows traffic only from the load balancer's group.
5. The server downloads updates by going out through the NAT gateway.`, `
1. Create a VPC \`10.0.0.0/16\` with a public subnet \`10.0.1.0/24\` and a private subnet \`10.0.2.0/24\`.
2. Attach an internet gateway. Add a default route to it in the public route table only.
3. Launch an instance in each subnet and compare: only the public one can be reached.
4. Use **Reachability Analyzer** from the internet gateway to the private instance and read why it is blocked.
5. Delete everything. If you made a NAT gateway, delete it first, because it is billed every hour.`, `
- Put databases and application servers in private subnets.
- Reference security groups by ID instead of wide address ranges.
- Security groups can only allow. To **block** one address, use a network ACL.
- Turn on **VPC Flow Logs** to see accepted and rejected traffic.
- Use endpoints so calls to S3 or Secrets Manager stay on the AWS network.`, `
- VPCs, subnets, route tables, security groups and internet gateways are free.
- NAT gateways charge by the hour **and** per GB. They are a common surprise on the bill.
- Gateway endpoints for S3 and DynamoDB are free and remove much of that NAT traffic.
- Public IPv4 addresses are charged hourly, even while in use.
- Use one NAT gateway per zone in production, so losing one zone doesn't cut off the others.`, `
Check in this order when a connection fails:

1. **Route table**: is there a path to the destination, and back?
2. **Security group**: is the port open to the right source?
3. **Network ACL**: are inbound and the return ports (1024–65535) both allowed?
4. **Address**: does the instance have a public IP, if it needs one?
5. **The application**: is it listening on that port?

A **timeout** usually means the network blocked it. **Connection refused** means you reached the server and nothing was listening. Also watch for overlapping address ranges, which stop VPC peering, and subnets that run out of addresses.`, `
- Security group: **stateful**, allow only, on the resource. Network ACL: **stateless**, allow and deny, on the subnet.
- Private servers need to download updates: **NAT gateway in a public subnet**.
- Connect many VPCs: **Transit Gateway**. Peering is not transitive.
- Private access to S3: **gateway endpoint**. To most other services: **interface endpoint**.
- AWS reserves **5 addresses** in every subnet.`]),
lesson("amazon-cloudfront", "Amazon CloudFront", "CloudFront", "intermediate", 80, ["clf", "saa", "dva", "soa"], "Serve content from a location near each visitor. Caching rules, private origins and why users still see the old file.", [`
CloudFront is a content delivery network. It keeps copies of your content at **edge locations** around the world, so a visitor in Mumbai doesn't wait for a server in Virginia.

Use it in front of websites, images, video, downloads and APIs. Even uncacheable requests get faster, because they travel most of the way on the AWS network.`, `
- **Distribution**: your CloudFront setup, with its own domain name.
- **Origin**: where the real content lives, such as S3 or a load balancer.
- **Behavior**: rules for a path, such as \`/images/*\`.
- **Cache policy**: what counts as the same request, and how long to keep it.
- **Invalidation**: removes files from the cache early.
- **Origin access control (OAC)**: lets only CloudFront read your bucket.`, `
1. A visitor asks for \`/logo.png\`. DNS sends them to a nearby edge location.
2. The edge looks in its cache. A **hit** is returned at once.
3. On a **miss**, CloudFront asks a larger regional cache, then the origin.
4. The answer is stored for its time to live (TTL) and returned.
5. The next visitor nearby gets the cached copy.

The **cache key** decides whether two requests match. Add headers, cookies or query strings to it only when they really change the response.`, `
1. Put a small website in a private S3 bucket.
2. Create a distribution with that bucket as the origin and choose **origin access control**. Add the bucket policy it gives you.
3. Set the default root object to \`index.html\`.
4. Request a file twice and compare the header:

\`\`\`
curl -sI https://d111111abcdef8.cloudfront.net/logo.png | grep -i x-cache
\`\`\`

The first reply says \`Miss from cloudfront\` and the second says \`Hit from cloudfront\`.`, `
- Keep the bucket private and allow only the distribution with OAC.
- Redirect HTTP to HTTPS.
- Attach **AWS WAF** to filter bad requests at the edge. AWS Shield Standard is included.
- Use **signed URLs** for one private file and **signed cookies** for many.
- A certificate for your own domain must be in ACM in **us-east-1**.`, `
You pay for data sent to visitors and for requests. Data moving from an AWS origin to CloudFront is free, so it often costs less than serving from S3 or EC2 directly.

- A higher cache hit ratio means a faster site and a smaller origin.
- A **price class** limits which locations are used.
- Turn on compression.
- **Origin Shield** adds one more cache layer to protect a busy origin.`, `
- **Users see the old file**: the TTL has not ended. Invalidate now, and in future put a version in the file name, such as \`app.3f2a.js\`.
- **403 from S3**: the bucket policy doesn't allow the distribution, or the file doesn't exist.
- **Low hit ratio**: too many cookies or query strings in the cache key.
- **502**: the origin's certificate is invalid or doesn't match its name.
- **504**: the origin is too slow, or its security group blocks CloudFront.
- **Someone sees another user's page**: a private response was cached. Send \`Cache-Control: private, no-store\` for personal pages.`, `
- Lower latency for visitors worldwide: **CloudFront**.
- S3 content that must be reached only through CloudFront: **OAC**.
- Static IP addresses or non-HTTP traffic: **Global Accelerator** instead.
- Small changes at the edge, such as a redirect: **CloudFront Functions**. Heavier logic: **Lambda@Edge**.
- Certificate Region: **us-east-1**.`]),
lesson("amazon-route-53", "Amazon Route 53", "Route 53", "beginner", 85, ["clf", "saa", "soa"], "DNS on AWS: turning names into addresses, sending users to the best place and failing over when something breaks.", [`
Route 53 is AWS's DNS service. It turns a name such as \`shop.example.com\` into an address, registers domain names and checks whether your endpoints are healthy.

It answers the question "where should this visitor go?". The traffic itself never passes through it.`, `
- **Hosted zone**: all the records for one domain. It can be public, or private to your VPCs.
- **Record**: a name, a type and a value.
- **A / AAAA**: name to an IPv4 or IPv6 address. **CNAME**: name to another name. **MX**: mail. **TXT**: text, often for verification.
- **Alias**: an AWS record type that points to a load balancer, CloudFront or S3 website.
- **TTL**: how long others remember the answer.
- **Health check**: watches an endpoint.`, `
1. A browser asks a **resolver** for \`shop.example.com\`.
2. The resolver asks the root servers, then the \`.com\` servers, who name your Route 53 servers.
3. Route 53 checks its routing policy and health checks, then answers.
4. The resolver remembers the answer for the TTL.
5. The browser connects straight to that address.

Because answers are remembered, a DNS change is not instant everywhere.`, `
1. Create a **private** hosted zone \`lab.internal\` linked to a test VPC. It needs no real domain.
2. Add an A record \`app.lab.internal\` with a private address and a TTL of 60.
3. From an instance in the VPC, look it up and watch the TTL count down:

\`\`\`
dig app.lab.internal +noall +answer
\`\`\`

4. Change the address and see how long the old answer stays.
5. Delete the records and the zone.`, `
- Lock the domain against transfer and turn on auto-renew. A lapsed domain takes everything down.
- Limit who can change records with IAM. DNS control means control of your traffic and certificates.
- Delete records that point to resources you removed. Attackers can claim the old target; this is called **subdomain takeover**.
- Turn on DNSSEC signing if your organisation needs it.`, `
Route 53 is built for a 100% availability SLA and scales by itself. You pay a small monthly fee per hosted zone, plus queries and health checks. Queries to **alias** records that point at AWS resources are free.

Routing policies:

- **Simple**: one answer.
- **Weighted**: split traffic, for example 90/10 for a new version.
- **Latency**: the Region with the lowest delay.
- **Failover**: primary, then standby.
- **Geolocation**: by the visitor's location.
- **Multivalue**: several healthy answers.`, `
- **Change not visible**: someone still holds the old answer. Lower the TTL a day *before* a planned move.
- **New domain doesn't resolve**: the name servers at the registrar don't match the hosted zone.
- **Failover didn't happen**: the record has no health check attached, or the TTL is too long.
- **Health check fails but the site works**: the firewall blocks Route 53's checkers.
- **Private zone doesn't answer**: turn on DNS support and DNS hostnames for the VPC.`, `
- A CNAME cannot be used at the top of a domain (\`example.com\`). An **alias** can.
- Gradual release: **weighted**. Best performance: **latency**. Disaster recovery: **failover**.
- Legal or language rules by country: **geolocation**.
- Route 53 can also register domains.
- Between your data centre and a VPC: **Route 53 Resolver endpoints**.`]),
lesson("elastic-load-balancing", "Elastic Load Balancing", "ELB", "beginner", 65, ["clf", "saa", "soa"], "One front door for many servers. Pick the right load balancer, set health checks well and read 502, 503 and 504 correctly.", [`
A load balancer is one address in front of many servers. It sends each request to a healthy server and stops using servers that fail.

Use one whenever more than one server does the same job. It gives you availability across zones, a place to end HTTPS and safe deployments.`, `
- **Application Load Balancer (ALB)**: understands HTTP. Routes by path, host name or header.
- **Network Load Balancer (NLB)**: TCP, UDP and TLS. Very fast, with static IP addresses.
- **Gateway Load Balancer**: sends traffic through security appliances.
- **Listener**: the port and protocol it accepts.
- **Rule**: which requests go where.
- **Target group**: the servers, containers, addresses or functions.
- **Health check**: the test that decides who gets traffic.`, `
1. A visitor connects to the load balancer's DNS name on port 443.
2. The listener ends TLS using a certificate from ACM.
3. Rules are checked in order: \`/api/*\` to one target group, everything else to another.
4. A healthy target in that group is chosen.
5. The load balancer opens its own connection to the target and passes the visitor's address in \`X-Forwarded-For\`.
6. When a target is removed, it first finishes the requests in progress. This is **deregistration delay**.`, `
1. Launch two small web servers in different zones, each showing its own name.
2. Create a target group with the health check path \`/health\` and register both.
3. Create an ALB in two public subnets and forward to the group.
4. Refresh the page and watch the name change.
5. Stop the web service on one server. Watch it turn **unhealthy** while the site keeps working.
6. Delete the load balancer, target group and servers.`, `
- Put the load balancer in public subnets and the servers in private ones.
- Servers should accept traffic only from the load balancer's security group.
- Redirect port 80 to 443 and use a modern TLS policy.
- Attach **AWS WAF** to an ALB to filter attacks.
- Turn on access logs, which are written to S3, and deletion protection.`, `
You pay per hour plus a usage unit called an LCU, which covers connections, data and rules. One ALB can serve many applications using host and path rules, which is cheaper than one each.

Load balancers scale by themselves. With an Auto Scaling group, scale on **ALBRequestCountPerTarget** for web traffic; it often fits better than CPU.`, `
- **502 Bad Gateway**: the target closed the connection or sent an invalid reply. The application crashed, or its keep-alive timeout is shorter than the load balancer's.
- **503 Service Unavailable**: no targets are registered, or none can take the request.
- **504 Gateway Timeout**: the target didn't reply in time. Look for slow queries.
- **All targets unhealthy**: wrong health path or port, or a security group blocks the check.
- **Healthy but broken**: the health check only tests that the server is on. Make it check what matters, without failing every server when one shared dependency is slow.`, `
- Route by URL path or host name: **ALB**.
- Static IP, UDP or extreme performance: **NLB**.
- Third-party firewalls: **Gateway Load Balancer**.
- Real visitor address behind an ALB: the **X-Forwarded-For** header.
- Keep a user on the same server: **sticky sessions**, though storing sessions in ElastiCache or DynamoDB is better.`]),
lesson("amazon-ecs", "Amazon ECS", "ECS", "intermediate", 90, ["saa", "dva", "soa"], "Run containers without learning Kubernetes. Tasks, services, Fargate and the two roles everyone mixes up.", [`
ECS runs containers for you. You describe a container once, say how many copies you want, and ECS keeps them running and replaces failures.

It is simpler than Kubernetes and fits closely with IAM, load balancers and CloudWatch. Choose EKS when you need the Kubernetes API or its tools.`, `
- **Cluster**: a logical group for your work.
- **Task definition**: the recipe, with image, CPU, memory, ports and roles.
- **Task**: one running copy of the recipe.
- **Service**: keeps a set number of tasks running and connects them to a load balancer.
- **Launch type**: **Fargate** (no servers to manage) or **EC2** (your own instances).
- **ECR**: where images are stored.`, `
1. You push an image to ECR and register a task definition that uses it.
2. You create a service and ask for three tasks.
3. ECS finds room for them across zones. With Fargate, AWS provides the machine.
4. The **execution role** pulls the image and sends logs.
5. Each task gets its own network address and is added to the target group.
6. If a task stops, the service starts another. When you deploy, it starts new tasks and waits for health checks before stopping old ones.`, `
1. Create a cluster and a Fargate task definition with a public web server image, 0.25 vCPU and 0.5 GB.
2. Run a service with two tasks.
3. Stop one task by hand and watch ECS replace it.
4. See why a task stopped:

\`\`\`
aws ecs describe-tasks --cluster lab --tasks TASK_ID \\
  --query "tasks[].{why:stoppedReason,exit:containers[].exitCode}"
\`\`\`

5. Set the desired count to 0, then delete the service and cluster.`, `
- **Task role**: what your *application* may do, such as read a bucket.
- **Execution role**: what *ECS* needs to start the task, such as pull the image and read secrets.
- Pass passwords from Secrets Manager in the \`secrets\` section, never as plain text.
- Run as a user other than root with a read-only file system where you can.
- Turn on image scanning in ECR.`, `
- Fargate charges for the CPU and memory each task asks for, while it runs.
- **Fargate Spot** is much cheaper for work that can be interrupted.
- The EC2 launch type can cost less at large, steady scale, but you patch and size the servers.
- Service Auto Scaling changes the number of tasks using CPU, memory or requests per target.`, `
- **CannotPullContainerError**: wrong image name, missing permission on the execution role, or no path to ECR from a private subnet.
- **Exit code 137**: the container ran out of memory or was killed. Raise the limit or fix the leak.
- **Tasks keep restarting**: the health check fails before the application is ready. Add a grace period.
- **Deployment never finishes**: turn on the **deployment circuit breaker** so it rolls back.
- **AccessDenied in the application**: you changed the execution role when you needed the task role.`, `
- Containers with no servers to manage: **Fargate**.
- Application permissions: **task role**. Pulling images: **execution role**.
- Must keep Kubernetes tools and manifests: **EKS**.
- Shared files between tasks: **EFS**.
- Fault-tolerant and cheap: **Fargate Spot**.`]),
lesson("amazon-eks", "Amazon EKS", "EKS", "advanced", 95, ["saa", "soa"], "Managed Kubernetes on AWS. What AWS runs, what you run, and how to read a pod that won't start.", [`
EKS is Kubernetes with the control plane run by AWS. Kubernetes keeps containers running the way you describe: how many copies, how they find each other and how they update.

Use it when your team already knows Kubernetes, needs its tools or runs on more than one platform. If you only need to run a few containers, ECS is less work.`, `
- **Control plane**: the Kubernetes API and its database. AWS runs it across zones.
- **Node**: a machine that runs containers. Managed node groups, Fargate or EKS Auto Mode.
- **Pod**: one or more containers that run together.
- **Deployment**: keeps a number of pods running and updates them.
- **Service**: a stable address for changing pods.
- **Ingress**: HTTP routes from outside, usually an ALB.
- **Namespace**: a way to divide a cluster.`, `
1. You send a Deployment to the Kubernetes API with \`kubectl apply\`.
2. The request is checked by IAM, then by Kubernetes permissions (RBAC).
3. The scheduler finds a node with enough free CPU and memory.
4. The node pulls the image and starts the pod.
5. The VPC network plugin gives each pod a real address from your subnet.
6. When the **readiness probe** passes, the Service sends it traffic.
7. If a pod or node dies, Kubernetes makes a replacement.`, `
You can learn most of this on your own computer with **kind** or **minikube**, at no cost.

\`\`\`
kubectl create deployment web --image=nginx --replicas=3
kubectl get pods -o wide
kubectl delete pod POD_NAME      # watch a new one appear
kubectl set image deployment/web nginx=nginx:does-not-exist
kubectl describe pod POD_NAME    # read the Events at the end
kubectl rollout undo deployment/web
\`\`\`

If you make a real EKS cluster, delete it the same day. The control plane is billed every hour.`, `
- Give pods AWS permissions with **EKS Pod Identity** or **IAM roles for service accounts**. Don't put permissions on the node role, which every pod can share.
- Keep the API endpoint private, or limit which addresses can reach it.
- Kubernetes Secrets are only encoded, not hidden. Limit access with RBAC and consider Secrets Manager.
- Use network policies, because by default every pod can talk to every other pod.`, `
You pay for the control plane by the hour, plus nodes, load balancers and NAT. Older Kubernetes versions move to **extended support**, which costs several times more per hour, so plan upgrades.

- **Horizontal Pod Autoscaler**: more pods.
- **Karpenter** or **Cluster Autoscaler**: more nodes.
- Set CPU and memory **requests** close to real use. Requests that are too high leave you paying for empty machines.`, `
- **Pending**: no node has enough room, or no node matches the rules.
- **ImagePullBackOff**: wrong image name or no permission.
- **CrashLoopBackOff**: the application starts and dies. Run \`kubectl logs POD --previous\`.
- **OOMKilled**: it used more memory than its limit.
- **Running but no traffic**: the readiness probe fails or the Service labels don't match.
- **No free addresses**: pods use subnet addresses, so small subnets run out. Use larger subnets or prefix delegation.`, `
- AWS runs the control plane; you are responsible for your workloads and, unless you use Fargate or Auto Mode, much of the node care.
- AWS permissions for a pod: **Pod Identity** or **IRSA**.
- No nodes to manage: **Fargate** or **Auto Mode**.
- Kubernetes in your own data centre: **EKS Anywhere**.
- Simplest way to run containers on AWS: usually **ECS with Fargate**, not EKS.`]),
lesson("amazon-sqs", "Amazon SQS", "SQS", "beginner", 75, ["clf", "saa", "dva"], "Queues that stop one slow part from breaking the rest. Visibility timeout, retries and dead-letter queues.", [`
SQS is a message queue. One part of your system leaves a message and carries on. Another part picks it up when it is ready.

Use it when work can happen a little later: sending email, resizing images, processing orders. If the worker is slow or down, messages wait safely instead of being lost.`, `
- **Producer**: sends messages.
- **Consumer**: receives, works and deletes.
- **Standard queue**: almost unlimited speed, at-least-once delivery, order not guaranteed.
- **FIFO queue**: strict order and no duplicates within a five-minute window.
- **Visibility timeout**: how long a message stays hidden while someone works on it.
- **Dead-letter queue (DLQ)**: where messages go after failing too many times.`, `
1. The producer sends a message and gets an immediate reply.
2. SQS stores it across several zones.
3. A consumer asks for messages. The message becomes **invisible** to others.
4. The consumer finishes and **deletes** it.
5. If the consumer crashes, the visibility timeout ends and the message appears again for someone else.
6. After the number of tries you set, SQS moves it to the dead-letter queue.

Receiving does not delete. If you forget step 4, the same message is processed again and again.`, `
1. Create a queue \`orders\` and another \`orders-dlq\`. Set the redrive policy to move messages after 3 receives.
2. Send a message and receive it, without deleting it:

\`\`\`
aws sqs send-message --queue-url "$Q" --message-body '{"order":101}'
aws sqs receive-message --queue-url "$Q" --visibility-timeout 5 --wait-time-seconds 10
\`\`\`

3. Wait five seconds and receive it again. Do this until it moves to the DLQ.
4. Use **DLQ redrive** to send it back, then delete both queues.`, `
- Allow only the producer to send and only the consumer to receive and delete.
- Encryption at rest is on by default with SQS-managed keys. Use KMS for your own key.
- When S3 or SNS sends to the queue, the queue policy must allow it. Add a source condition so nobody else can.
- Don't put passwords or card numbers in messages.`, `
You pay per request. Two settings cut the cost: **batching**, up to 10 messages in one request, and **long polling**, which waits up to 20 seconds instead of returning empty.

Scale consumers on the number of waiting messages. Lambda does this by itself; for ECS or EC2, use a backlog-per-worker metric.`, `
- **Processed twice**: the visibility timeout is shorter than the work. Set it above the longest job. With Lambda, AWS suggests six times the function timeout.
- **Queue keeps growing**: consumers are too slow or failing. Alarm on \`ApproximateAgeOfOldestMessage\`.
- **One bad message blocks others**: add a DLQ.
- **Messages disappear**: they passed the retention time, four days by default and 14 at most.
- **Whole batch retried**: report partial batch failures from Lambda so only the failed ones return.`, `
- Decouple two parts of a system: **SQS**.
- One message to many receivers: **SNS**, often with a queue for each receiver. This is **fan-out**.
- Order matters and no duplicates: **FIFO**.
- Failed messages kept for study: **dead-letter queue**.
- Fewer empty replies: **long polling**.
- Many consumers replaying a stream: **Kinesis**, not SQS.`]),
lesson("aws-cloudformation", "AWS CloudFormation", "CloudFormation", "intermediate", 100, ["clf", "saa", "dva", "soa"], "Describe infrastructure in a file and let AWS build it. Stacks, change sets, drift and safe rollbacks.", [`
CloudFormation builds AWS resources from a text file. The file is the plan, and AWS works out what to create, in which order.

You can review it, keep it in Git and build the same setup again for testing or in another Region. Clicking in the console gives you none of that. Terraform does a similar job across many providers.`, `
- **Template**: the YAML or JSON file.
- **Stack**: the resources made from one template, managed as a group.
- **Resources**: the only required section.
- **Parameters**: values you give at deploy time.
- **Outputs**: values to show or share with other stacks.
- **Change set**: a preview of what will change.
- **Drift**: when real resources no longer match the template.
- **StackSet**: the same stack in many accounts and Regions.`, `
1. You submit a template and parameters.
2. CloudFormation reads the references between resources and works out the order.
3. It calls the AWS APIs to create each one and records the events.
4. If any step fails, it **rolls back** to the last working state.
5. To update, you submit a changed template. Each change means no interruption, some interruption or **replacement**, where the old resource is deleted and a new one is made.`, `
1. Save this as \`bucket.yaml\`:

\`\`\`
Resources:
  Notes:
    Type: AWS::S3::Bucket
    DeletionPolicy: Retain
    Properties:
      VersioningConfiguration:
        Status: Enabled
Outputs:
  BucketName:
    Value: !Ref Notes
\`\`\`

2. Deploy it: \`aws cloudformation deploy --stack-name notes --template-file bucket.yaml\`
3. Change a setting by hand in the console, then run **Detect drift**.
4. Delete the stack. The bucket stays, because of \`DeletionPolicy: Retain\`. Delete it yourself.`, `
- Never write a password in a template. Use a dynamic reference to Secrets Manager.
- Use a **service role** so people can deploy without having wide permissions themselves.
- Protect databases with a **stack policy**, termination protection and \`DeletionPolicy: Retain\` or \`Snapshot\`.
- Creating IAM resources needs you to confirm with \`CAPABILITY_IAM\`. Read what it creates first.
- Check templates with **cfn-lint** and **CloudFormation Guard** before deploying.`, `
There is no charge for CloudFormation itself with AWS resource types; you pay for what it creates. The saving is real: delete a test stack and everything in it goes together.

Split large systems into stacks by how often they change: network, data, application. Share values with exports or Parameter Store. Use **StackSets** for many accounts.`, `
- **ROLLBACK_COMPLETE**: the first creation failed. You can only delete the stack and try again. Read the *first* failed event, not the last.
- **UPDATE_ROLLBACK_FAILED**: it couldn't go back, often because someone changed something by hand. Fix that, then continue the rollback.
- **Database replaced by surprise**: a property change needed replacement. Always read the change set.
- **Can't delete the stack**: a bucket isn't empty, or another stack uses its export.
- **Drift**: someone made an urgent change in the console. Put it in the template afterwards.`, `
- Infrastructure as code from AWS: **CloudFormation**.
- Preview before updating: **change set**.
- Find manual changes: **drift detection**.
- Keep the database when the stack is deleted: **DeletionPolicy**.
- Many accounts and Regions: **StackSets**.
- Write infrastructure in Python or TypeScript: **AWS CDK**, which produces CloudFormation.`]),
lesson("amazon-bedrock", "Amazon Bedrock", "Bedrock", "intermediate", 110, ["clf", "saa"], "Use AI models through one API. Knowledge bases, guardrails, agents and how to control cost and wrong answers.", [`
Bedrock gives you foundation models from several companies through one AWS API. You don't run GPUs, and you use the same IAM, logging and billing as the rest of AWS.

Use it for summarising, question answering over your documents, sorting text and assistants. Choose SageMaker AI when you need to train or host your own models. For plain rules, ordinary code is cheaper and more reliable.`, `
- **Foundation model**: a large model that is already trained.
- **Prompt**: your instructions and the input.
- **Token**: a piece of text, often a few characters. Cost and limits are counted in tokens.
- **Knowledge base**: finds relevant parts of your documents and gives them to the model. This is retrieval-augmented generation (RAG).
- **Guardrail**: filters harmful content, blocked topics and personal data.
- **Agent**: a model that can plan steps and call your tools.`, `
1. A user asks a question.
2. The application searches the knowledge base for the closest passages.
3. It sends the question, the passages and the instructions to the model.
4. A guardrail checks what goes in and what comes out.
5. The model answers, with links to the passages it used.
6. Token counts and delay go to CloudWatch.

The model does not learn from your question, and it doesn't know your documents unless you send them.`, `
1. Choose a small model in the console **Playground** and ask it to summarise a paragraph.
2. Do the same from Python:

\`\`\`
import boto3
client = boto3.client("bedrock-runtime")
reply = client.converse(
    modelId="MODEL_ID_FROM_THE_CONSOLE",
    system=[{"text": "Answer in two short sentences."}],
    messages=[{"role": "user", "content": [{"text": "What is a VPC?"}]}],
    inferenceConfig={"maxTokens": 200, "temperature": 0.2},
)
print(reply["output"]["message"]["content"][0]["text"], reply["usage"])
\`\`\`

3. Look at \`usage\` and work out the cost of one call from the pricing page.`, `
- AWS states that your prompts and answers are not used to train the base models or shared with model providers.
- Limit \`bedrock:InvokeModel\` to the models you approve.
- Treat text in documents and web pages as untrusted. It can contain hidden instructions; this is **prompt injection**.
- Give an agent the smallest set of tools, and ask a person before it changes anything.
- Use an interface VPC endpoint to keep calls on the AWS network.`, `
- **On-demand**: pay per input and output token.
- **Batch**: cheaper for work that can wait.
- **Provisioned throughput**: reserved capacity.
- **Prompt caching**: cheaper when many calls start with the same long text.

Use the smallest model that passes your tests, set a limit on output length, and send only the passages that matter.`, `
- **ThrottlingException**: you passed the request or token quota. Retry with backoff, spread the load or ask for more.
- **AccessDeniedException**: missing IAM permission, or the model isn't available to your account in that Region.
- **Confident but wrong answers**: ground it in your documents, ask for sources, and let it say "I don't know".
- **Cost jumps**: long chat history is sent again with every call. Shorten or summarise it.
- **Worse after a change**: keep a set of test questions and run them before changing a prompt or model.`, `
- Foundation models through an API with no servers: **Bedrock**.
- Build, train and host your own: **SageMaker AI**.
- Answers from company documents without training: **RAG with a knowledge base**.
- Block topics or hide personal data: **Guardrails**.
- Lower **temperature** gives steadier answers; higher gives more variety.`]),
];

type Opt = [string, boolean, string];
const q = (key: string, service: string, difficulty: StarterQuestion["difficulty"], certifications: Cert[], tag: string, prompt: string, options: Opt[], explanation: string, reference: string, kind: StarterQuestion["kind"] = "single"): StarterQuestion =>
  ({ key, kind, difficulty, domain: service === "Bedrock" ? "ai" : "aws", service, certifications, tags: [tag], prompt, options, explanation, reference: `https://docs.aws.amazon.com/${reference}` });

const LAMBDA = "lambda/latest/dg/welcome.html", S3 = "AmazonS3/latest/userguide/Welcome.html", RDS = "AmazonRDS/latest/UserGuide/Welcome.html", DDB = "amazondynamodb/latest/developerguide/Introduction.html", VPC = "vpc/latest/userguide/what-is-amazon-vpc.html",
  CF = "AmazonCloudFront/latest/DeveloperGuide/Introduction.html", R53 = "Route53/latest/DeveloperGuide/Welcome.html", ELB = "elasticloadbalancing/latest/userguide/what-is-load-balancing.html", ECS = "AmazonECS/latest/developerguide/Welcome.html",
  EKS = "eks/latest/userguide/what-is-eks.html", SQS = "AWSSimpleQueueService/latest/SQSDeveloperGuide/welcome.html", CFN = "AWSCloudFormation/latest/UserGuide/Welcome.html", BR = "bedrock/latest/userguide/what-is-bedrock.html";

export const SERVICE_QUESTIONS: StarterQuestion[] = [
  q("svc-lambda-limit", "Lambda", "beginner", ["clf", "saa", "dva"], "limits", "A nightly report takes 40 minutes to run. Why is a single Lambda function a poor choice?", [["Lambda can't run on a schedule", false, "EventBridge Scheduler can start a function at any time."], ["A Lambda function can run for at most 15 minutes", true, "It would be stopped long before the report finished."], ["Lambda can't write to S3", false, "It can, with the right execution role."], ["Lambda only supports Python", false, "It supports several runtimes and container images."]], "One invocation is limited to 15 minutes. Use ECS on Fargate or AWS Batch for longer jobs, or split the work into steps.", LAMBDA),
  q("svc-lambda-role", "Lambda", "beginner", ["dva", "soa"], "security", "A function gets AccessDenied when it reads an object from S3. Where should you look first?", [["The function's execution role", true, "This role decides what the function's code may do."], ["The function's memory setting", false, "Memory affects speed, not permission."], ["The IAM user who created the function", false, "The function doesn't use its creator's permissions."], ["The function's timeout", false, "A timeout gives a different error."]], "Code in a function acts as its execution role. That role needs s3:GetObject on the object, and the bucket policy must not deny it.", LAMBDA, "troubleshooting"),
  q("svc-lambda-rds", "Lambda", "intermediate", ["saa", "dva"], "databases", "During a sale, hundreds of concurrent Lambda functions cause \"too many connections\" on an RDS database. What fixes this with the least change?", [["Raise the function timeout", false, "Connections would stay open even longer."], ["Turn on Multi-AZ", false, "That adds a standby. It doesn't add connections."], ["Move the database to a public subnet", false, "This is unsafe and unrelated."], ["Put RDS Proxy between the functions and the database", true, "The proxy shares a small pool of connections among many functions."]], "Each execution environment opens its own connection. RDS Proxy pools and reuses them.", LAMBDA, "scenario"),
  q("svc-lambda-cold", "Lambda", "intermediate", ["saa", "dva"], "performance", "An API must answer quickly even after a quiet period. Which setting removes cold starts for a known number of requests?", [["Reserved concurrency", false, "It sets aside and caps capacity but doesn't keep environments warm."], ["A dead-letter queue", false, "This stores failed events."], ["Provisioned concurrency", true, "It keeps that many environments started and ready."], ["A longer timeout", false, "The start-up delay would be the same."]], "Provisioned concurrency prepares environments in advance. Reserved concurrency only guarantees and limits how many can run.", LAMBDA),

  q("svc-s3-class", "S3", "beginner", ["clf", "saa"], "cost", "You don't know how often a set of files will be read, and it may change. Which storage class needs no planning?", [["S3 Standard-IA", false, "Good when you know files are rarely read; each read has a fee."], ["S3 Intelligent-Tiering", true, "It moves objects between tiers based on real use."], ["S3 Glacier Deep Archive", false, "Retrieval takes hours."], ["S3 One Zone-IA", false, "Kept in one zone and priced for rare reads."]], "Intelligent-Tiering watches access and moves objects by itself, for a small monitoring fee.", S3),
  q("svc-s3-endpoint", "S3", "intermediate", ["saa", "soa"], "networking", "Servers in a private subnet send terabytes to S3 through a NAT gateway and the bill is high. What is the best fix?", [["Move the servers to a public subnet", false, "This exposes them and isn't needed."], ["Add a second NAT gateway", false, "You would still pay for every GB."], ["Add a gateway VPC endpoint for S3", true, "Traffic goes to S3 privately with no hourly or data charge for the endpoint."], ["Turn on S3 Transfer Acceleration", false, "It adds cost and is for long distances."]], "Gateway endpoints for S3 and DynamoDB are free. A route sends S3 traffic past the NAT gateway.", S3, "scenario"),
  q("svc-s3-recover", "S3", "beginner", ["clf", "saa", "soa"], "resilience", "Versioning is on. Someone deletes an object with the console's normal delete. What happens?", [["A delete marker is added and older versions stay", true, "Remove the marker to get the object back."], ["All versions are erased", false, "You would have to delete each version by its ID."], ["The object moves to Glacier", false, "Only a lifecycle rule does that."], ["The delete is refused", false, "Object Lock can refuse deletion of a version; versioning alone doesn't."]], "With versioning, a simple delete hides the object behind a delete marker, so it can be recovered.", S3),
  q("svc-s3-secure", "S3", "intermediate", ["saa", "soa"], "security", "Which TWO actions help stop a bucket being made public by mistake?", [["Turn on Block Public Access for the account", true, "It overrides policies and ACLs that would allow public access."], ["Turn on versioning", false, "It protects against deletes, not exposure."], ["Turn on Transfer Acceleration", false, "It only affects speed."], ["Keep ACLs disabled (bucket owner enforced)", true, "Nobody can then make one object public with an ACL."]], "Block Public Access is the main safety switch. Disabling ACLs removes another way to expose single objects.", S3, "multi"),

  q("svc-rds-ha", "RDS", "beginner", ["clf", "saa"], "availability", "A production database must keep working if one Availability Zone fails. What do you turn on?", [["A read replica in the same zone", false, "It would fail with the zone."], ["Storage autoscaling", false, "This only grows the disk."], ["Manual snapshots", false, "A restore takes time and makes a new database."], ["Multi-AZ deployment", true, "A synchronous standby in another zone takes over by itself."]], "Multi-AZ is for availability. Read replicas are mainly for read performance.", RDS),
  q("svc-rds-reads", "RDS", "beginner", ["saa", "dva"], "performance", "Reports with heavy SELECT queries slow down the main application. What is the best first step?", [["Send the reports to a read replica", true, "The main database no longer does that work."], ["Turn on Multi-AZ for the instance", false, "That standby can't answer queries."], ["Turn on deletion protection", false, "Useful, but not for speed."], ["Shorten the backup retention", false, "This has little effect on query load."]], "Read replicas take read-only traffic. They can be slightly behind, which is fine for most reports.", RDS, "scenario"),
  q("svc-rds-encrypt", "RDS", "intermediate", ["saa", "soa"], "security", "An existing RDS instance is not encrypted and must be. How do you do it?", [["Tick \"encryption\" and reboot", false, "Encryption can't be switched on for an existing instance."], ["Turn on TLS", false, "This protects data in transit, not on disk."], ["Copy a snapshot with encryption and restore from the copy", true, "The restored instance is encrypted. Then switch the application over."], ["Create an unencrypted replica", false, "It would also be unencrypted."]], "Take a snapshot, copy it with a KMS key, restore it as a new instance, and point the application to the new endpoint.", RDS),
  q("svc-rds-full", "RDS", "intermediate", ["soa"], "troubleshooting", "An RDS instance shows the status storage-full and writes fail. What should you do to recover and stop it happening again?", [["Delete the automated backups", false, "Backups aren't stored on the instance's disk."], ["Increase storage, turn on storage autoscaling and alarm on FreeStorageSpace", true, "This restores writes, then prevents and warns about a repeat."], ["Reboot the instance", false, "The disk would still be full."], ["Shrink the storage", false, "Allocated storage can't be made smaller."]], "More storage brings the database back. Autoscaling and an alarm on FreeStorageSpace prevent the next one.", RDS, "troubleshooting"),

  q("svc-ddb-fit", "DynamoDB", "beginner", ["clf", "saa"], "choosing", "Which need suits DynamoDB best?", [["Reports that join ten tables", false, "Relational databases or a warehouse suit this."], ["A file share for Windows servers", false, "Use Amazon FSx."], ["Session data looked up by ID for millions of users", true, "Simple key lookups with steady speed at any size."], ["A boot disk for EC2", false, "Use EBS."]], "DynamoDB is made for fast lookups by key at large scale.", DDB),
  q("svc-ddb-hot", "DynamoDB", "advanced", ["saa", "dva"], "design", "A table uses today's date as its partition key. Writes are throttled although total capacity looks fine. Why?", [["The table needs more indexes", false, "More indexes would add writes."], ["All of today's writes go to one partition", true, "One key value sends everything to the same place."], ["DynamoDB can't store dates", false, "Dates are stored as strings or numbers."], ["The table is in the wrong Region", false, "This would add delay, not throttling."]], "A hot partition has its own limit. Choose a key with many values, such as a device or customer ID.", DDB, "troubleshooting"),
  q("svc-ddb-query", "DynamoDB", "intermediate", ["dva"], "performance", "Why is a Query usually better than a Scan?", [["Query is encrypted and Scan is not", false, "Both use encrypted data."], ["Scan can't use filters", false, "It can, but it still reads and charges for every item first."], ["Query works on tables without keys", false, "Every table has a partition key, and Query needs it."], ["Query reads only items with the given partition key", true, "Less is read, so it is faster and cheaper."]], "A Scan reads the full table and then filters. A Query goes directly to the matching items.", DDB),
  q("svc-ddb-dax", "DynamoDB", "intermediate", ["saa", "dva"], "performance", "A product page is read very often and needs microsecond reads from DynamoDB. What do you add?", [["DynamoDB Accelerator (DAX)", true, "An in-memory cache made for DynamoDB."], ["A local secondary index", false, "It changes sort order, not speed to microseconds."], ["Point-in-time recovery", false, "This is for restoring data."], ["DynamoDB Streams", false, "This is a feed of changes."]], "DynamoDB gives single-digit milliseconds. DAX caches repeated reads and answers in microseconds.", DDB),

  q("svc-vpc-public", "VPC", "beginner", ["clf", "saa"], "routing", "What makes a subnet public?", [["Its name includes \"public\"", false, "Names have no effect."], ["Its route table sends internet traffic to an internet gateway", true, "This route is the only real difference."], ["It has a NAT gateway inside it", false, "A NAT gateway sits in a public subnet but doesn't make it public."], ["Its security group allows port 80", false, "Security groups belong to resources, not subnets."]], "A route from 0.0.0.0/0 to an internet gateway makes a subnet public.", VPC),
  q("svc-vpc-timeout", "VPC", "intermediate", ["saa", "soa"], "troubleshooting", "A connection to a server on port 443 times out. Another port on the same server says \"connection refused\". What does this suggest about port 443?", [["The server has crashed", false, "It answered on the other port."], ["The certificate has expired", false, "You would connect and then see a certificate error."], ["The traffic is being dropped, probably by a security group or network ACL", true, "Dropped packets get no answer, so the client waits."], ["DNS is wrong", false, "The other port reached the right server."]], "A timeout usually means the network dropped the packet. \"Refused\" means it arrived and nothing was listening.", VPC, "troubleshooting"),
  q("svc-vpc-nacl", "VPC", "intermediate", ["saa", "soa"], "security", "You must block one bad IP address from reaching a whole subnet. What do you use?", [["A network ACL with a deny rule", true, "ACLs work on the subnet and can deny."], ["A security group with a deny rule", false, "Security groups only have allow rules."], ["A route table entry", false, "Routes choose the next hop for a destination, not which sources are allowed."], ["An IAM policy", false, "IAM controls AWS API calls, not network packets."]], "Security groups can only allow. Network ACLs can allow and deny, and are checked in number order.", VPC),
  q("svc-vpc-peering", "VPC", "advanced", ["saa"], "design", "VPC A is peered with B, and B with C. A can't reach C. Why?", [["Peering works only within one Region", false, "Inter-Region peering exists."], ["C needs an internet gateway", false, "Peering doesn't use the internet."], ["The VPCs must be in the same account", false, "Peering works across accounts."], ["Peering is not transitive", true, "Traffic can't pass through B to reach C."]], "Peer A and C directly, or use Transit Gateway when there are many VPCs.", VPC, "architecture"),

  q("svc-cf-why", "CloudFront", "beginner", ["clf", "saa"], "performance", "Visitors far from your Region say images load slowly. What is the best answer?", [["A bigger EC2 instance", false, "The distance stays the same."], ["CloudFront in front of the images", true, "Copies are served from a location near each visitor."], ["A second internet gateway", false, "A VPC has one, and it isn't the limit."], ["Multi-AZ RDS", false, "This is about database availability."]], "CloudFront caches content at edge locations, which cuts delay and origin load.", CF),
  q("svc-cf-oac", "CloudFront", "intermediate", ["saa", "soa"], "security", "Files in S3 must be reachable only through CloudFront. What do you set up?", [["A public bucket with a secret name", false, "Names can be found, and the bucket is still public."], ["Versioning on the bucket", false, "This is unrelated to access."], ["Origin access control and a bucket policy for the distribution", true, "Only signed requests from your distribution are allowed."], ["A NAT gateway", false, "CloudFront doesn't use your NAT gateway."]], "Origin access control signs CloudFront's requests, and the bucket policy accepts only that distribution. Keep Block Public Access on.", CF, "architecture"),
  q("svc-cf-stale", "CloudFront", "intermediate", ["dva", "soa"], "caching", "You uploaded a new app.js but visitors still get the old one. What is the best long-term fix?", [["Use versioned file names, such as app.3f2a.js", true, "A new name is a new cache entry, so visitors get it at once."], ["Ask visitors to clear their browsers", false, "Edge copies would still be old, and few would do it."], ["Turn off CloudFront", false, "You would lose the benefit."], ["Move the bucket to another Region", false, "The cache would still hold the old file."]], "An invalidation fixes it today. Versioned names avoid the problem and allow long cache times.", CF, "troubleshooting"),
  q("svc-cf-cert", "CloudFront", "intermediate", ["saa", "soa"], "tls", "You want to use your own domain with HTTPS on CloudFront. Where must the ACM certificate be?", [["In the origin's Region", false, "That one is for the load balancer, if you have it."], ["In every Region", false, "One certificate is enough."], ["In the visitor's nearest Region", false, "CloudFront spreads it for you."], ["In us-east-1", true, "CloudFront reads ACM certificates only from this Region."]], "CloudFront is global, and its viewer certificates must be in US East (N. Virginia).", CF),

  q("svc-r53-alias", "Route 53", "intermediate", ["saa", "soa"], "records", "You need example.com itself (not www) to point to a load balancer. Which record do you use?", [["CNAME", false, "DNS doesn't allow a CNAME at the top of a domain."], ["MX", false, "This is for mail servers."], ["Alias A record", true, "It works at the top of the domain and follows the load balancer's addresses."], ["TXT", false, "This holds text only."]], "Alias records are a Route 53 feature for AWS targets. They work at the zone apex and queries to them are free.", R53),
  q("svc-r53-weighted", "Route 53", "beginner", ["clf", "saa"], "routing", "You want 10% of visitors to try a new version. Which routing policy fits?", [["Weighted", true, "Give the records weights of 90 and 10."], ["Failover", false, "It uses the second target only when the first is unhealthy."], ["Geolocation", false, "It splits by place, not by percentage."], ["Simple", false, "It has no control over the split."]], "Weighted routing splits DNS answers in the proportion you choose.", R53),
  q("svc-r53-ttl", "Route 53", "intermediate", ["soa"], "operations", "You will move a site to a new address on Saturday. What should you do some days before?", [["Raise the TTL to one week", false, "People would keep the old address for longer."], ["Delete the hosted zone", false, "The site would go offline."], ["Turn on DNSSEC", false, "It proves answers are genuine; it doesn't speed up changes."], ["Lower the record's TTL", true, "Resolvers will forget the old address sooner."]], "Lower the TTL at least one old TTL before the move. Raise it again when everything is stable.", R53, "scenario"),
  q("svc-r53-failover", "Route 53", "intermediate", ["saa", "soa"], "availability", "Which TWO things does Route 53 failover routing need to work well?", [["A health check on the primary", true, "Route 53 must know when the primary is down."], ["A CNAME at the zone apex", false, "This isn't allowed in DNS."], ["A secondary record to answer with", true, "This is where visitors go after a failure."], ["Both targets in one subnet", false, "They would be likely to fail together."]], "Failover returns the secondary answer when the primary's health check fails. A short TTL makes it take effect sooner.", R53, "multi"),

  q("svc-elb-path", "ELB", "beginner", ["clf", "saa"], "choosing", "Requests to /api must go to one group of servers and /images to another. Which load balancer do you use?", [["Network Load Balancer", false, "It works with connections, not URL paths."], ["Application Load Balancer", true, "It reads HTTP requests and routes by path."], ["Gateway Load Balancer", false, "It is for security appliances."], ["Two Elastic IP addresses", false, "These don't route by path."]], "Path and host routing need a load balancer that understands HTTP: the ALB.", ELB),
  q("svc-elb-static", "ELB", "intermediate", ["saa"], "choosing", "A customer's firewall allows only fixed IP addresses, and the protocol is plain TCP. Which do you choose?", [["Application Load Balancer", false, "Its addresses can change, and it is for HTTP."], ["CloudFront", false, "It is for HTTP and uses many addresses."], ["Route 53 simple routing", false, "DNS doesn't give the servers a fixed front door."], ["Network Load Balancer with Elastic IPs", true, "It has one static address per zone and handles TCP."]], "An NLB can have an Elastic IP in each zone.", ELB, "architecture"),
  q("svc-elb-504", "ELB", "intermediate", ["soa"], "troubleshooting", "Visitors get HTTP 504 from an ALB, but all targets are healthy. What is the most likely cause?", [["The application takes too long to reply", true, "The ALB gave up before the target answered."], ["No targets are registered", false, "That gives 503."], ["The certificate has expired", false, "The browser would show a certificate warning."], ["DNS points to the wrong place", false, "The visitor reached the ALB."]], "504 means the target didn't answer in time. Look at target response time, slow queries and outside calls. 502 means a bad or broken reply.", ELB, "troubleshooting"),
  q("svc-elb-xff", "ELB", "beginner", ["dva", "soa"], "operations", "Behind an ALB, your web server logs show only the load balancer's private addresses. How do you get the visitor's address?", [["Turn on Multi-AZ", false, "Unrelated."], ["Open the security group to everyone", false, "Unsafe, and it doesn't change the log."], ["Read the X-Forwarded-For header", true, "The ALB puts the visitor's address there."], ["Use a bigger instance", false, "Unrelated."]], "The ALB makes a new connection to the server and passes the visitor's address in X-Forwarded-For.", ELB),

  q("svc-ecs-roles", "ECS", "intermediate", ["dva", "soa"], "security", "Code in an ECS container gets AccessDenied from DynamoDB. Which role needs the permission?", [["The task execution role", false, "ECS uses it to pull images and write logs."], ["The task role", true, "Your application code uses this one."], ["The developer's IAM user", false, "The container doesn't use it."], ["The load balancer's role", false, "Load balancers don't give containers permissions."]], "The task role is for your code. The execution role is for ECS itself when it starts the task.", ECS, "troubleshooting"),
  q("svc-ecs-fargate", "ECS", "beginner", ["clf", "saa"], "choosing", "A small team wants to run containers and never patch a server. What fits best?", [["ECS with the EC2 launch type", false, "You still look after the instances."], ["Containers on one EC2 instance", false, "You manage it all, and it is a single point of failure."], ["AWS Snowball", false, "This moves data physically."], ["ECS with Fargate", true, "AWS provides and patches the machines."]], "Fargate runs each task without servers for you to see or manage.", ECS),
  q("svc-ecs-137", "ECS", "intermediate", ["dva", "soa"], "troubleshooting", "A container often stops with exit code 137. What should you check first?", [["Memory use against the limit", true, "137 means it was killed, most often for using too much memory."], ["The DNS TTL", false, "Not related to exit codes."], ["The image name", false, "A wrong name fails before the container starts."], ["The target group's port", false, "This gives failed health checks, not usually 137."]], "137 is 128 + 9, a forced kill. The stopped reason often says OutOfMemory. Raise the limit or fix the leak.", ECS, "troubleshooting"),
  q("svc-ecs-service", "ECS", "beginner", ["saa", "dva"], "concepts", "Which ECS part keeps three copies of a container running and replaces any that stop?", [["Task definition", false, "This is the recipe."], ["Cluster", false, "This is a logical group."], ["Service", true, "It holds the desired count and replaces failed tasks."], ["Repository", false, "ECR repositories store images."]], "A service keeps the desired number of tasks and can connect them to a load balancer.", ECS),

  q("svc-eks-shared", "EKS", "beginner", ["clf", "saa"], "concepts", "With EKS and managed node groups, what does AWS run fully for you?", [["Your application's code", false, "This is always yours."], ["Your Kubernetes manifests", false, "You write and apply them."], ["The Kubernetes control plane", true, "The API servers and their database run across zones."], ["Your pods' memory limits", false, "You set them."]], "AWS runs the control plane. You run the workloads and decide when to update the nodes.", EKS),
  q("svc-eks-pending", "EKS", "intermediate", ["soa"], "troubleshooting", "A pod stays in Pending. What is the most common reason?", [["The application has a bug", false, "The pod hasn't started, so the code hasn't run."], ["No node has enough free CPU or memory for its requests", true, "The scheduler can't find a place for it."], ["The readiness probe fails", false, "The pod would be Running but not Ready."], ["The Service has the wrong labels", false, "This stops traffic, not scheduling."]], "kubectl describe pod shows the reason at the end. Add nodes, use an autoscaler or lower requests that are too high.", EKS, "troubleshooting"),
  q("svc-eks-identity", "EKS", "advanced", ["saa", "soa"], "security", "One pod needs to read one S3 bucket. What is the safest way to allow it?", [["EKS Pod Identity or IAM roles for service accounts", true, "Only pods with that service account get the role."], ["Add S3 access to the node role", false, "Every pod on the node could use it."], ["Put access keys in the image", false, "Keys in images leak and don't expire."], ["Make the bucket public", false, "Everyone could read it."]], "Link an IAM role to the pod's service account, so it gets short-lived credentials for only what it needs.", EKS),
  q("svc-eks-ip", "EKS", "advanced", ["soa"], "networking", "New pods fail to start, with errors about assigning an IP address. The nodes have free CPU and memory. Why?", [["The control plane is out of disk", false, "AWS manages this."], ["Pods can't have IP addresses", false, "Each pod gets one."], ["The image is too large", false, "This gives a pull or disk error."], ["The subnet has no free addresses", true, "The VPC plugin gives each pod an address from the subnet."]], "Use larger subnets, add a secondary CIDR range or turn on prefix delegation if the limit is per node.", EKS, "troubleshooting"),

  q("svc-sqs-why", "SQS", "beginner", ["clf", "saa"], "design", "An order website fails whenever the email system is slow. What change helps most?", [["Put email jobs in an SQS queue and process them separately", true, "The order finishes at once and email is sent when ready."], ["Give the website more memory", false, "It would still wait for the email system."], ["Turn on S3 versioning", false, "Unrelated."], ["Send each email twice", false, "This adds load."]], "A queue decouples the two parts. Messages wait safely while the slow part catches up.", SQS, "architecture"),
  q("svc-sqs-dup", "SQS", "intermediate", ["saa", "dva"], "troubleshooting", "Jobs take 2 minutes and the visibility timeout is 30 seconds. What do you expect to see?", [["Messages are deleted after 30 seconds", false, "Only the consumer or the retention time removes them."], ["The queue refuses new messages", false, "Sending isn't affected."], ["The same job is done more than once", true, "The message becomes visible again while the first worker is still busy."], ["Messages arrive in strict order", false, "This needs a FIFO queue."]], "Set the visibility timeout above the longest job, or extend it while working. Make the work safe to repeat.", SQS, "troubleshooting"),
  q("svc-sqs-dlq", "SQS", "beginner", ["saa", "dva"], "resilience", "What is a dead-letter queue for?", [["Storing deleted messages for 30 days", false, "Deleted messages are gone."], ["Holding messages that failed too many times", true, "You can study them and send them back later."], ["Making messages arrive in order", false, "Use FIFO for this."], ["Sending a message to many receivers", false, "Use SNS for this."]], "After the maximum number of receives, SQS moves a message to the DLQ so it stops blocking work. Set an alarm on it.", SQS),
  q("svc-sqs-poll", "SQS", "intermediate", ["dva"], "cost", "Consumers make many calls that return no messages. How do you cut this cost?", [["Shorten the retention time", false, "This deletes waiting messages sooner."], ["Add more consumers", false, "This makes more empty calls."], ["Use a smaller message", false, "Empty calls would be the same."], ["Use long polling", true, "Each call waits up to 20 seconds for a message."]], "Long polling (wait time up to 20 seconds) reduces empty replies. Batching reduces calls further.", SQS),

  q("svc-cfn-changeset", "CloudFormation", "beginner", ["clf", "dva", "soa"], "operations", "How do you see what a template change will do before it happens?", [["Delete and create the stack", false, "This does the change, and more."], ["Run drift detection", false, "It compares current resources with the current template."], ["Create a change set", true, "It lists what will be added, changed or replaced."], ["Read the stack outputs", false, "These are values, not a preview."]], "A change set is a preview. Look for Replacement: True on databases and other stateful resources.", CFN),
  q("svc-cfn-retain", "CloudFormation", "intermediate", ["saa", "soa"], "data protection", "A database must stay when its stack is deleted. What do you add?", [["DeletionPolicy: Retain", true, "CloudFormation leaves the resource in place."], ["A longer stack name", false, "Names have no effect."], ["An Outputs section", false, "It shows values and protects nothing by itself."], ["A Parameter", false, "This is an input value."]], "Use Retain to keep it, or Snapshot to save a final copy. Add termination protection as well.", CFN),
  q("svc-cfn-drift", "CloudFormation", "intermediate", ["soa"], "operations", "Someone changed a security group in the console. How do you find how it differs from the template?", [["Look at the billing report", false, "It shows cost, not settings."], ["Run drift detection on the stack", true, "It shows each property that no longer matches."], ["Create a StackSet", false, "This is for many accounts."], ["Restart the stack", false, "There is no such action."]], "Drift detection compares real settings with the template. Then update the template or undo the manual change.", CFN),
  q("svc-cfn-rollback", "CloudFormation", "advanced", ["dva", "soa"], "troubleshooting", "A new stack is in ROLLBACK_COMPLETE. What can you do with it?", [["Update it with a fixed template", false, "This state doesn't accept updates."], ["Wait for it to try again", false, "It won't."], ["Turn on Multi-AZ", false, "Unrelated."], ["Delete it, fix the cause and create it again", true, "Deleting is the only action for a failed first creation."]], "Read the events and find the first CREATE_FAILED line; it holds the real cause. Later ones are often only cancelled.", CFN, "troubleshooting"),

  q("svc-br-vs", "Bedrock", "beginner", ["clf"], "choosing", "You want to use ready-made AI models through an API, with no servers. Which service fits?", [["Amazon Bedrock", true, "It offers models from several companies through one API."], ["Amazon EMR", false, "This is for big data tools such as Spark."], ["Amazon Lightsail", false, "This is simple virtual servers."], ["AWS Batch", false, "This runs batch jobs."]], "Bedrock is for using foundation models. SageMaker AI is for building, training and hosting your own.", BR),
  q("svc-br-rag", "Bedrock", "intermediate", ["clf", "saa"], "design", "An assistant must answer from your company's documents, which change every week. What is the best approach?", [["Train a new model each week", false, "Slow, costly and not needed."], ["Raise the temperature", false, "This gives more variety, not more knowledge."], ["Use a knowledge base with retrieval (RAG)", true, "It finds current passages when the question is asked."], ["Ask users to paste the documents", false, "This doesn't scale and passes limits."]], "RAG gives the model fresh passages with each question and can show its sources.", BR, "architecture"),
  q("svc-br-cost", "Bedrock", "intermediate", ["saa"], "cost", "Which TWO steps lower the cost of a busy chat assistant?", [["Send the full history with every message", false, "You pay for those tokens each time."], ["Use the smallest model that passes your tests", true, "Smaller models usually cost less per token."], ["Remove the output limit", false, "Answers could become longer and cost more."], ["Summarise old messages and limit the answer length", true, "Fewer tokens go in and out."]], "Cost follows tokens and model choice. Cut both, and keep a test set to check quality.", BR, "multi"),
  q("svc-br-inject", "Bedrock", "advanced", ["saa"], "security", "An agent reads web pages and can also send email. A page contains hidden text telling it to email private data. What is the best protection?", [["A longer prompt", false, "It can help a little but can't be relied on."], ["A lower temperature", false, "The agent could still follow the hidden text."], ["A larger model", false, "Size doesn't remove the risk."], ["Limited tools, with a person approving each email", true, "Even if the model is fooled, it can't act alone."]], "This is prompt injection. Treat outside text as untrusted, limit what tools can do and ask a person before actions that matter.", BR, "scenario"),
];

/** Everything the "Starter pack" button can add. */
export const ALL_STARTER_LESSONS: StarterLesson[] = [...STARTER_LESSONS, ...SERVICE_LESSONS];
export const ALL_STARTER_QUESTIONS: StarterQuestion[] = [...STARTER_QUESTIONS, ...SERVICE_QUESTIONS];
