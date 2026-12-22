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
                        credentialsId: 'dockerhub-trispa',
                        usernameVariable: 'DOCKER_USER',
                        passwordVariable: 'DOCKER_TOKEN'
                    )
                ]) {
                    powershell '''
                        $ErrorActionPreference = "Stop"

                        $context = docker context show
                        $engine = docker context inspect $context --format '{{.Endpoints.docker.Host}}'

                        $config = Join-Path $env:TEMP ("jenkins-docker-" + [guid]::NewGuid())
                        New-Item -ItemType Directory -Path $config | Out-Null

                        try {
                            $env:DOCKER_TOKEN | docker --config $config login --username $env:DOCKER_USER --password-stdin

                            if ($LASTEXITCODE -ne 0) {
                                throw "Docker Hub login failed"
                            }

                            docker --config $config --host $engine push "$env:IMAGE_NAME`:ci-$env:BUILD_NUMBER"

                            if ($LASTEXITCODE -ne 0) {
                                throw "Docker Hub push failed"
                            }
                        } finally {
                            Remove-Item -LiteralPath $config -Recurse -Force
                        }
                    '''
                }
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