# AI Usage and Debugging Report

## GMT458 Final Project
Student ID: 2220674004
Project: DiDE – SafeRoute & ReView

## 1. AI Tools Used

ChatGPT was used as a development assistant during the
implementation ,testing and documentation of the project.

The main uses were:
- Explaining existing JavaScript and Express code
- Developing the ReView PostgreSQL migration
- Configuring JMeter and GitHub Actions
- Preparing technical documentation

## 2. Problems Encountered and Solutions

### Problem 1: SafeRoute was not displayed
Cause: The new code was accidentally written to
public/app.js.backup instead of public/app.js.

Solution: The modified file was checked and copied to the
correct application file. SafeRoute was then tested on the map.

### Problem 2: ReView returned HTML instead of JSON
Cause: The browser received a 404 response because the new
backend endpoint was not available in the running server process.

Solution: The Node.js server was restarted. The endpoint was
then verified with an HTTP 401 response for an unauthenticated request.

### Problem 3: ReView migration file was not found
Cause: The migrations folder and SQL file were initially
created at incorrect paths.

Solution: The directory structure was corrected and the SQL
migration was successfully executed in PostgreSQL.

### Problem 4: JMeter could not load the test plan
Cause: The .jmx file was saved at an unexpected location.

Solution: The test plan was moved to tests/jmeter and
executed in non-GUI mode.

### Problem 5: Excessive JMeter errors
Cause: The unrestricted load test generated 114,700
java.net.BindException errors.

Solution: A controlled load test was performed using a
Constant Throughput Timer. It completed 60 requests with
zero reported errors.

### Problem 6: Images were missing in Docker
Cause: Local uploads were excluded from the Docker image.

Solution: The public/uploads directory was mounted into
the application container for local testing.

### Problem 7: Docker routing was unavailable
Cause: The application container could not reach OSRM
through its original localhost URLs.

Solution: The application was connected to the OSRM Docker
network and configured to use container service addresses.
Route creation was subsequently tested successfully.

## 3. Verification and Limitations

The suggested implementations were checked through local
functional tests, JavaScript syntax checks, GitHub Actions,
JMeter and Docker.

AI-generated code required manual debugging and adaptation
to the existing project architecture.

The first ReView implementation still requires additional
security review before public deployment.

## 4. Conclusion

AI assistance accelerated development, especially when
analyzing an unfamiliar codebase. However, successful results
required testing, corrections and verification by the developer.
