#!/usr/bin/env python3
"""Kakeibo CDK Application entry point."""
import aws_cdk as cdk

from stacks.dynamodb_stack import DynamoDbStack
from stacks.cognito_stack import CognitoStack
from stacks.s3_cloudfront_stack import S3CloudFrontStack
from stacks.api_lambda_stack import ApiLambdaStack

app = cdk.App()

env = cdk.Environment(region="ap-northeast-1")

dynamodb = DynamoDbStack(app, "KakeiboDynamoDb", env=env)
cognito = CognitoStack(app, "KakeiboCognito", env=env)
hosting = S3CloudFrontStack(app, "KakeiboHosting", env=env)
api = ApiLambdaStack(
    app,
    "KakeiboApi",
    dynamodb_tables=dynamodb.tables,
    cognito_user_pool=cognito.user_pool,
    env=env,
)

app.synth()
