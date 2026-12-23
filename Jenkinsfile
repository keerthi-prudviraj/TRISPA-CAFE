pipeline {
    agent {
        label 'windows-docker'
    }

    options {
        skipDefaultCheckout()
        disableConcurrentBuilds()
        timestamps()
    }

    environment {
        IMAGE_NAME = 'prudvirajkeerthi/trispa-cafe'
    }

    stages {
        stage('GitHub Checkout') {
            steps {
                deleteDir()
                checkout scm
            }
        }

        stage('Install Dependencies') {
            steps {
                bat 'npm ci'
            }
        }

        stage('Dependency Security Audit') {
            steps {
                bat 'npm audit --audit-level=high'
            }
        }

        stage('TypeScript Validation') {
            steps {
                bat 'npm run lint'
            }
        }

        stage('Automated Testing') {
            steps {
                bat 'npm test'
            }
        }

        stage('Production Build') {
            steps {
                bat 'npm run build'
            }
        }

        stage('Docker Image Build') {
            steps {
                bat 'docker build --pull -t %IMAGE_NAME%:ci-%BUILD_NUMBER% .'
            }
        }

        stage('Trivy Security Scan') {
            steps {
                bat 'docker save -o trispa-image.tar %IMAGE_NAME%:ci-%BUILD_NUMBER%'

                bat '''
                    docker run --rm ^
                      -v trivy-cache:/root/.cache/trivy ^
                      --mount "type=bind,source=%WORKSPACE%/trispa-image.tar,target=/scan/image.tar,readonly" ^
                      aquasec/trivy:latest image ^
                      --input /scan/image.tar ^
                      --severity HIGH,CRITICAL ^
                      --exit-code 1
                '''
            }
        }

        stage('Container Smoke Test') {
            steps {
                powershell '''
                    $ErrorActionPreference = "Stop"
                    $name = "trispa-ci-$env:BUILD_NUMBER"
                    $image = "$env:IMAGE_NAME`:ci-$env:BUILD_NUMBER"

                    docker run -d --name $name -p 127.0.0.1:3002:3000 $image

                    if ($LASTEXITCODE -ne 0) {
                        exit 1
                    }

                    try {
                        $healthy = $false
                        for ($i = 0; $i -lt 30; $i++) {
                            try {
                                $result = Invoke-RestMethod http://127.0.0.1:3002/api/health -TimeoutSec 5
                                if ($result.status -eq "ok") {
                                    $healthy = $true
                                    break
                                }
                            } catch {
                                Start-Sleep -Seconds 2
                            }
                        }

                        if (-not $healthy) {
                            docker logs $name
                            throw "Container health check failed"
                        }

                        Write-Host "Container smoke test passed"
                    } finally {
                        docker rm -f $name
                    }
                '''
            }
        }

        stage('Docker Hub Push') {
            steps {
                withCredentials([
                    usernamePassword(
                        credentialsId: 'dockerhub-trispa-v2',
                        usernameVariable: 'DOCKER_USER',
                        passwordVariable: 'DOCKER_TOKEN'
                    )
                ]) {
                    powershell '''
                        $ErrorActionPreference = "Stop"

                        $context = (docker context show).Trim()
                        $engine = (docker context inspect $context --format '{{.Endpoints.docker.Host}}').Trim()

                        $image = '{0}:ci-{1}' -f $env:IMAGE_NAME, $env:BUILD_NUMBER

                        $config = Join-Path $env:TEMP ("docker-auth-" + [guid]::NewGuid())

                        New-Item -ItemType Directory -Path $config | Out-Null

                        try {
                            $pair = $env:DOCKER_USER.Trim() + ":" + $env:DOCKER_TOKEN.Trim()

                            $auth = [Convert]::ToBase64String(
                                [Text.Encoding]::UTF8.GetBytes($pair)
                            )

                            $dockerConfig = @{
                                auths = @{
                                    "https://index.docker.io/v1/" = @{
                                        auth = $auth
                                    }
                                }
                            } | ConvertTo-Json -Depth 5

                            [IO.File]::WriteAllText(
                                (Join-Path $config "config.json"),
                                $dockerConfig,
                                (New-Object System.Text.UTF8Encoding($false))
                            )

                            docker --config $config --host $engine push $image

                            if ($LASTEXITCODE -ne 0) {
                                throw "Docker Hub push failed"
                            }

                            Write-Host "Docker Hub push successful"
                        } finally {
                            Remove-Item -LiteralPath $config -Recurse -Force
                        }
                    '''
                }
            }
        }
        stage('Deploy to Local Kubernetes') {
            steps {
                powershell '''
                    $ErrorActionPreference = "Stop"

                    $env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User") + ";" + $env:Path

                    $image = '{0}:ci-{1}' -f $env:IMAGE_NAME, $env:BUILD_NUMBER

                    kind load docker-image $image --name trispa-cafe

                    if ($LASTEXITCODE -ne 0) {
                        throw "Kind image loading failed"
                    }

                    kubectl --context kind-trispa-cafe -n trispa-cafe set image deployment/trispa-web "web=$image"

                    if ($LASTEXITCODE -ne 0) {
                        throw "Kubernetes deployment failed"
                    }

                    kubectl --context kind-trispa-cafe -n trispa-cafe rollout status deployment/trispa-web --timeout=180s

                    if ($LASTEXITCODE -ne 0) {
                        throw "Kubernetes rollout failed"
                    }

                    kubectl --context kind-trispa-cafe -n trispa-cafe get pods -o wide

                    Write-Host "TRISPA CAFE Kubernetes deployment successful"
                '''
            }
        }

    }

    post {
        success {
            echo 'TRISPA CAFE CI pipeline completed successfully!'
        }

        failure {
            echo 'Pipeline failed. Check the failed stage logs.'
        }

        always {
            bat 'if exist trispa-image.tar del /q trispa-image.tar'
        }
    }
}
